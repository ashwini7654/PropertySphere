import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const querySchema = paginationQuerySchema.extend({
  leaseId: z.string().uuid().optional(),
});

export function createRentSchedulesRouter(db: DbPool): Router {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requireRole('OWNER', 'ACTIVE_TENANT', 'ADMIN'),
    validate({ query: querySchema }),
    async (req, res, next) => {
      try {
        const { page, limit, leaseId } = req.query as unknown as z.infer<typeof querySchema>;
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (leaseId) {
          params.push(leaseId);
          conditions.push(`rs.lease_id = $${params.length}`);
        }
        if (req.user!.role === 'OWNER') {
          params.push(req.user!.id);
          conditions.push(`l.owner_id = $${params.length}`);
        } else if (req.user!.role === 'ACTIVE_TENANT') {
          params.push(req.user!.id);
          conditions.push(`l.tenant_id = $${params.length}`);
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM rent_schedules rs
           JOIN leases l ON l.id = rs.lease_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT rs.*
           FROM rent_schedules rs
           JOIN leases l ON l.id = rs.lease_id
           ${where}
           ORDER BY rs.due_date ASC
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
