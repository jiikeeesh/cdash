import { prisma } from './db';
import {
  touchPresence,
  setUserStatus,
  removePresence,
  isUserOnline,
  getUserStatus,
  getLastActive,
  UserPresenceStatus,
} from './presence';

export const PRESENCE_ONLINE_THRESHOLD_MS = 150 * 1000; // 2.5 minutes (handles background browser tab timer throttling)

const globalForPresenceDb = globalThis as unknown as {
  presenceTableReady?: Promise<void>;
};

async function ensurePresenceTable(): Promise<void> {
  if (!globalForPresenceDb.presenceTableReady) {
    globalForPresenceDb.presenceTableReady = prisma
      .$executeRaw`
        CREATE TABLE IF NOT EXISTS user_presence (
          user_id TEXT PRIMARY KEY,
          last_seen BIGINT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active'
        )
      `
      .then(() => undefined)
      .catch((err) => {
        globalForPresenceDb.presenceTableReady = undefined;
        throw err;
      });
  }
  return globalForPresenceDb.presenceTableReady;
}

/**
 * Record a live heartbeat (and status) in PostgreSQL + in-memory cache so
 * online presence works reliably across serverless instances.
 */
export async function upsertPresenceDb(
  userId: string,
  status: UserPresenceStatus
): Promise<void> {
  if (!userId) return;
  setUserStatus(userId, status);
  touchPresence(userId, status);

  try {
    await ensurePresenceTable();
    const now = BigInt(Date.now());
    await prisma.$executeRaw`
      INSERT INTO user_presence (user_id, last_seen, status)
      VALUES (${userId}, ${now}, ${status})
      ON CONFLICT (user_id)
      DO UPDATE SET last_seen = EXCLUDED.last_seen, status = EXCLUDED.status
    `;
  } catch (err) {
    console.error('Failed to upsert user_presence:', err);
  }
}

/**
 * Remove a user's live presence row on explicit logout.
 */
export async function removePresenceDb(userId: string): Promise<void> {
  if (!userId) return;
  removePresence(userId);

  try {
    await ensurePresenceTable();
    await prisma.$executeRaw`
      DELETE FROM user_presence WHERE user_id = ${userId}
    `;
  } catch (err) {
    console.error('Failed to delete user_presence:', err);
  }
}

/**
 * Fetch all currently online users (heartbeat within the last 45 seconds)
 * from PostgreSQL, merged with local in-memory presence.
 */
export async function getOnlinePresenceMapDb(): Promise<
  Map<string, { lastActive: number; status: UserPresenceStatus }>
> {
  const result = new Map<string, { lastActive: number; status: UserPresenceStatus }>();
  const cutoffMs = Date.now() - PRESENCE_ONLINE_THRESHOLD_MS;

  try {
    await ensurePresenceTable();
    const cutoff = BigInt(cutoffMs);
    const rows = await prisma.$queryRaw<
      Array<{ user_id: string; last_seen: bigint | number | string; status: string }>
    >`
      SELECT user_id, last_seen, status
      FROM user_presence
      WHERE last_seen >= ${cutoff}
    `;

    for (const row of rows) {
      const lastActive = Number(row.last_seen);
      const status = (row.status || 'active') as UserPresenceStatus;
      if (status !== 'offline') {
        result.set(row.user_id, { lastActive, status });
      }
    }
  } catch (err) {
    console.error('Failed to query user_presence:', err);
  }

  return result;
}

/**
 * Helper to check if a single user is online given a pre-fetched DB presence map
 * (with in-memory fallback).
 */
export function resolveOnlineEntry(
  userId: string,
  dbMap: Map<string, { lastActive: number; status: UserPresenceStatus }>
): { isOnline: boolean; lastActive: number | null; status: UserPresenceStatus } {
  const dbEntry = dbMap.get(userId);
  if (dbEntry) {
    return {
      isOnline: true,
      lastActive: dbEntry.lastActive,
      status: dbEntry.status,
    };
  }
  if (isUserOnline(userId)) {
    return {
      isOnline: true,
      lastActive: getLastActive(userId),
      status: getUserStatus(userId),
    };
  }
  return {
    isOnline: false,
    lastActive: getLastActive(userId),
    status: 'offline',
  };
}
