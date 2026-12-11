import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/app/lib/db';
import { UserPresenceStatus } from '@/app/lib/presence';
import {
  upsertPresenceDb,
  removePresenceDb,
  getOnlinePresenceMapDb,
  resolveOnlineEntry,
} from '@/app/lib/presence-db';
import { cacheGet, cacheSet, cacheInvalidate } from '@/app/lib/cache';
import { getActiveTaskBusynessForUser } from '@/app/lib/task-status';

// POST /api/presence -> Heartbeat ping / status update / logout notification
export async function POST(req: NextRequest) {
  try {
    const data = await req.json();
    const { userId, action, status, manual, tzOffsetMinutes } = data;

    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 });
    }

    if (action === 'logout') {
      await removePresenceDb(userId);
      try {
        await prisma.user.update({
          where: { id: userId },
          data: { status: 'offline' },
        });
        cacheInvalidate('presence');
        cacheInvalidate('users');
      } catch (err) {
        console.error('Failed to set user offline on logout:', err);
      }
      return NextResponse.json({ success: true, status: 'offline', timestamp: Date.now() });
    }

    const VALID_ONLINE_STATUSES = ['active', 'away', 'busy', 'dnd', 'ooo'];

    // Determine effective presence status:
    // 1. If user explicitly manually changed status, always respect their choice
    // 2. On heartbeat, check if an active calendar task overrides their status right now
    // 3. Otherwise preserve their DB-persisted (or client-reported) status instead of resetting to 'active'
    let effectiveStatus: UserPresenceStatus;
    if (manual && status && VALID_ONLINE_STATUSES.includes(status)) {
      effectiveStatus = status as UserPresenceStatus;
    } else {
      const activeTaskBusyness = await getActiveTaskBusynessForUser(userId, tzOffsetMinutes);
      if (activeTaskBusyness && VALID_ONLINE_STATUSES.includes(activeTaskBusyness)) {
        effectiveStatus = activeTaskBusyness as UserPresenceStatus;
      } else {
        // Read persisted DB status so serverless instances stay consistent
        let dbStatus: string | null = null;
        try {
          const userRecord = await prisma.user.findUnique({
            where: { id: userId },
            select: { status: true },
          });
          dbStatus = userRecord?.status ?? null;
        } catch {}

        if (dbStatus && VALID_ONLINE_STATUSES.includes(dbStatus)) {
          effectiveStatus = dbStatus as UserPresenceStatus;
        } else if (status && VALID_ONLINE_STATUSES.includes(status)) {
          effectiveStatus = status as UserPresenceStatus;
        } else {
          effectiveStatus = 'active';
        }
      }
    }

    await upsertPresenceDb(userId, effectiveStatus);

    // Persist effective status to user record in DB
    try {
      await prisma.user.update({
        where: { id: userId },
        data: { status: effectiveStatus },
      });
      cacheInvalidate('presence');
    } catch {}

    return NextResponse.json({ success: true, status: effectiveStatus, timestamp: Date.now() });
  } catch (e) {
    return NextResponse.json({ error: 'Failed to record presence' }, { status: 500 });
  }
}

// GET /api/presence?userId=...&role=... -> List online users according to permissions
// Admin: sees ALL users who are online.
// Moderator: sees ONLY the users assigned to/created by them who are online.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const userId = searchParams.get('userId');
    const role = searchParams.get('role');
    const statusParam = searchParams.get('status') as UserPresenceStatus | null;

    if (!userId || !role) {
      return NextResponse.json({ error: 'userId and role are required' }, { status: 400 });
    }

    // Touch the requesting user in DB + memory so they're marked online across instances
    const validOnlineStatuses: UserPresenceStatus[] = ['active', 'away', 'busy', 'dnd', 'ooo'];
    if (statusParam && validOnlineStatuses.includes(statusParam)) {
      await upsertPresenceDb(userId, statusParam);
    }

    // Fetch live online users from PostgreSQL (shared across all serverless instances)
    const onlineMap = await getOnlinePresenceMapDb();

    // Fast-path cached directory to eliminate DB roundtrip latency on heartbeats
    const cacheKey = 'presence:users_dir';
    let allUsers = cacheGet<any[]>(cacheKey);

    if (!allUsers) {
      allUsers = await prisma.user.findMany({
        select: {
          id: true,
          fullName: true,
          username: true,
          role: true,
          department: true,
          createdBy: true,
          status: true,
        },
      });
      // Cache for 10 seconds
      cacheSet(cacheKey, allUsers, 10000);
    }

    // Filter users by role permissions:
    // Admin: sees all users and moderators (not admins)
    // Moderator: sees ONLY users (role === 'user') explicitly assigned to them (not self, not other moderators, not admins)
    // User: sees only self
    let accessibleUsers = allUsers;
    if (role === 'admin') {
      accessibleUsers = allUsers.filter(
        (u) => u.role === 'user' || u.role === 'moderator'
      );
    } else if (role === 'moderator') {
      accessibleUsers = allUsers.filter((u) => {
        if (u.role !== 'user') return false;
        const managers = u.createdBy
          ? u.createdBy.split(',').map((id: string) => id.trim()).filter(Boolean)
          : [];
        return managers.includes(userId);
      });
    } else if (role === 'user') {
      accessibleUsers = allUsers.filter((u) => u.id === userId);
    }

    const presenceList = accessibleUsers.map((u) => {
      const entry = resolveOnlineEntry(u.id, onlineMap);
      return {
        id: u.id,
        fullName: u.fullName,
        username: u.username,
        role: u.role,
        department: u.department,
        isOnline: entry.isOnline,
        lastActive: entry.lastActive,
        status: entry.status,
      };
    });

    // Separate online and offline for easy display
    const onlineUsers = presenceList.filter((u) => u.isOnline);
    const offlineUsers = presenceList.filter((u) => !u.isOnline);

    return NextResponse.json(
      {
        onlineUsers,
        offlineUsers,
        totalAccessible: accessibleUsers.length,
        totalOnline: onlineUsers.length,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (e) {
    return NextResponse.json({ error: 'Failed to fetch presence' }, { status: 500 });
  }
}
