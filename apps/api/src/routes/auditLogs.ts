import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const querySchema = paginationQuerySchema.extend({
  entityType: z.string().min(1).optional(),
  action: z.string().min(1).optional(),
});

export function createAuditLogsRouter(db: DbPool): Router {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requireRole('ADMIN'),
    validate({ query: querySchema }),
    async (req, res, next) => {
      try {
        const { page, limit, entityType, action } = req.query as unknown as z.infer<
          typeof querySchema
        >;
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (entityType) {
          params.push(entityType);
          conditions.push(`al.entity_type = $${params.length}`);
        }
        if (action) {
          params.push(action);
          conditions.push(`al.action = $${params.length}`);
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM audit_logs al ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT al.id, al.actor_id, al.action, al.entity_type, al.entity_id,
                  al.old_values, al.new_values, al.request_id, al.created_at
           FROM audit_logs al
           ${where}
           ORDER BY al.created_at DESC, al.id DESC
           LIMIT $${params.length - 1} OFFSET $${params.length}`,
          params,
        );

        res.status(200).json(buildPaginatedResponse(rowsRes.rows, total, page, limit));
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
