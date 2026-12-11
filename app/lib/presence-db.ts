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

export const PRESENCE_ONLINE_THRESHOLD_MS = 75 * 1000; // 75 seconds (safely above 60s background tab throttle)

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
 * Record a live heartbeat (and status) in PostgreSQL using PostgreSQL's own NOW() clock
 * so online presence works reliably across serverless instances with zero clock skew.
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
    await prisma.$executeRaw`
      INSERT INTO user_presence (user_id, last_seen, status)
      VALUES (${userId}, (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT, ${status})
      ON CONFLICT (user_id)
      DO UPDATE SET
        last_seen = (EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT,
        status = EXCLUDED.status
    `;
  } catch (err) {
    console.error('Failed to upsert user_presence:', err);
  }
}

/**
 * Remove a user's live presence row on explicit logout or tab close.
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

export interface OnlinePresenceQueryResult {
  map: Map<string, { lastActive: number; status: UserPresenceStatus }>;
  fromDb: boolean;
}

/**
 * Fetch all currently online users (heartbeat within the last 75 seconds)
 * using PostgreSQL's own NOW() clock as the single source of truth.
 */
export async function getOnlinePresenceMapDb(): Promise<OnlinePresenceQueryResult> {
  const map = new Map<string, { lastActive: number; status: UserPresenceStatus }>();

  try {
    await ensurePresenceTable();
    const threshold = BigInt(PRESENCE_ONLINE_THRESHOLD_MS);
    const rows = await prisma.$queryRaw<
      Array<{ user_id: string; last_seen: bigint | number | string; status: string }>
    >`
      SELECT user_id, last_seen, status
      FROM user_presence
      WHERE last_seen >= ((EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT - ${threshold})
        AND last_seen <= ((EXTRACT(EPOCH FROM NOW()) * 1000)::BIGINT + 60000)
    `;

    for (const row of rows) {
      const lastActive = Number(row.last_seen);
      const status = (row.status || 'active') as UserPresenceStatus;
      if (status !== 'offline') {
        map.set(row.user_id, { lastActive, status });
      }
    }
    return { map, fromDb: true };
  } catch (err) {
    console.error('Failed to query user_presence:', err);
    return { map, fromDb: false };
  }
}

/**
 * Resolve online status for a single user.
 * When DB query succeeded, PostgreSQL is the strict source of truth (never overridden by stale in-memory cache).
 * Only falls back to in-memory presence if the DB query itself failed.
 */
export function resolveOnlineEntry(
  userId: string,
  result: OnlinePresenceQueryResult
): { isOnline: boolean; lastActive: number | null; status: UserPresenceStatus } {
  const dbEntry = result.map.get(userId);
  if (dbEntry) {
    return {
      isOnline: true,
      lastActive: dbEntry.lastActive,
      status: dbEntry.status,
    };
  }
  if (!result.fromDb && isUserOnline(userId)) {
    return {
      isOnline: true,
      lastActive: getLastActive(userId),
      status: getUserStatus(userId),
    };
  }
  return {
    isOnline: false,
    lastActive: null,
    status: 'offline',
  };
}
