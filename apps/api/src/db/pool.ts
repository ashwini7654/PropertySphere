import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

export interface QueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number | null;
}

export interface DbClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

export interface DbPool extends DbClient {
  connect(): Promise<DbClient & { release(): void }>;
  end(): Promise<void>;
}

const requiresSsl = env.DATABASE_URL.includes('sslmode=require');

export const pool: pg.Pool = new Pool({
  connectionString: requiresSsl
    ? env.DATABASE_URL.replace(/([?&])sslmode=require(&?)/, (_m, p1, p2) =>
        p2 ? p1 : '',
      )
    : env.DATABASE_URL,
  ...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

export async function withTransaction<T>(
  fn: (client: DbClient) => Promise<T>,
  targetPool: DbPool = pool,
): Promise<T> {
  const client = await targetPool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
