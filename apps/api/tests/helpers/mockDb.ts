import type { DbClient, DbPool, QueryResult } from '../../src/db/pool.js';

export type QueryHandler = (
  sql: string,
  params: unknown[],
) => Promise<QueryResult<Record<string, unknown>>> | QueryResult<Record<string, unknown>>;

export function createMockDb(handler: QueryHandler): DbPool {
  const client: DbClient & { release(): void } = {
    async query<T = Record<string, unknown>>(
      text: string,
      params: unknown[] = [],
    ): Promise<QueryResult<T>> {
      const normalized = text.trim().toUpperCase();
      if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') {
        return { rows: [], rowCount: 0 };
      }
      return (await handler(text, params)) as QueryResult<T>;
    },
    release() {
      // no-op for mock client
    },
  };

  return {
    query: client.query,
    async connect() {
      return client;
    },
    async end() {
      // no-op
    },
  };
}
