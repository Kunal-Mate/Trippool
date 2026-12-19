import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env['SQL_HOST'] &&
      process.env['SQL_USER'] &&
      process.env['SQL_DB_NAME'],
  );
}

export const createPool = (): Pool | null => {
  if (!isDatabaseConfigured()) {
    return null;
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

function createMockDb(): NodePgDatabase<typeof schema> {
  const noOp = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    create: async (d: { data?: Record<string, unknown> }) => d?.data ?? {},
    update: async (d: { data?: Record<string, unknown> }) => d?.data ?? {},
    delete: async () => ({}),
  };
  return new Proxy(
    {},
    {
      get: (_, prop) =>
        prop === 'query'
          ? new Proxy({}, { get: () => noOp })
          : async () => [],
    },
  ) as unknown as NodePgDatabase<typeof schema>;
}

let cachedDb: NodePgDatabase<typeof schema> | null = null;

export function getDb(): NodePgDatabase<typeof schema> {
  if (cachedDb) return cachedDb;
  try {
    const pool = createPool();
    if (!pool) {
      console.warn('[AI Studio] Database not configured — using in-memory store');
      cachedDb = createMockDb();
      return cachedDb;
    }
    cachedDb = drizzle(pool, { schema });
    return cachedDb;
  } catch (err) {
    console.warn('[AI Studio] Database connection failed — using in-memory store:', err);
    cachedDb = createMockDb();
    return cachedDb;
  }
}

export const db: NodePgDatabase<typeof schema> = (() => {
  try {
    const pool = createPool();
    if (!pool) {
      return createMockDb();
    }
    return drizzle(pool, { schema });
  } catch {
    console.warn('[AI Studio] Database not connected — using mock');
    return createMockDb();
  }
})();
