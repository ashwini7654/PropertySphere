import type { DbClient } from '../db/pool.js';

export interface AuditEntryInput {
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  oldValues?: unknown;
  newValues?: unknown;
  requestId?: string;
}

export async function recordAuditLog(db: DbClient, entry: AuditEntryInput): Promise<void> {
  await db.query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, request_id)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7)`,
    [
      entry.actorId ?? null,
      entry.action,
      entry.entityType,
      entry.entityId,
      entry.oldValues !== undefined ? JSON.stringify(entry.oldValues) : null,
      entry.newValues !== undefined ? JSON.stringify(entry.newValues) : null,
      entry.requestId ?? null,
    ],
  );
}
