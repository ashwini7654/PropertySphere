import { Router } from 'express';
import { z } from 'zod';
import { withTransaction, type DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const querySchema = paginationQuerySchema.extend({
  leaseId: z.string().uuid().optional(),
});

const settleDepositSchema = z.object({
  deductions: z.number().nonnegative(),
  reason: z.string().max(500).optional(),
});

export function createDepositsRouter(db: DbPool): Router {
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
          conditions.push(`d.lease_id = $${params.length}`);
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
           FROM deposits d
           JOIN leases l ON l.id = d.lease_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT d.*
           FROM deposits d
           JOIN leases l ON l.id = d.lease_id
           ${where}
           ORDER BY d.updated_at DESC
           LIMIT $${params.length - 1} OFFSET $${params.length}`,
          params,
        );

        res.status(200).json(buildPaginatedResponse(rowsRes.rows, total, page, limit));
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/:id/settle',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema, body: settleDepositSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const { deductions, reason } = req.body as z.infer<typeof settleDepositSchema>;

        const settled = await withTransaction(async (client) => {
          const existingRes = await client.query<{
            id: string;
            lease_id: string;
            owner_id: string;
            amount_held: string;
            status: string;
          }>(
            `SELECT d.id, d.lease_id, d.amount_held, d.status, l.owner_id
             FROM deposits d
             JOIN leases l ON l.id = d.lease_id
             WHERE d.id = $1
             LIMIT 1`,
            [id],
          );
          const existing = existingRes.rows[0];
          if (!existing) {
            throw notFound('Deposit record not found');
          }
          if (req.user!.role !== 'ADMIN' && existing.owner_id !== req.user!.id) {
            throw forbidden('You do not own the lease for this deposit');
          }

          const held = Number(existing.amount_held);
          if (deductions > held) {
            throw badRequest('Deductions cannot exceed amount held');
          }

          const refunded = Number((held - deductions).toFixed(2));
          const nextStatus =
            deductions === 0
              ? 'REFUNDED'
              : refunded === 0
                ? 'FORFEITED'
                : 'PARTIALLY_REFUNDED';

          const updatedRes = await client.query(
            `UPDATE deposits
             SET deductions = $1,
                 refunded_amount = $2,
                 amount_held = 0,
                 status = $3::deposit_status,
                 updated_at = NOW()
             WHERE id = $4
             RETURNING *`,
            [deductions, refunded, nextStatus, id],
          );

          await recordAuditLog(client, {
            actorId: req.user!.id,
            action: 'DEPOSIT_SETTLED',
            entityType: 'DEPOSIT',
            entityId: id,
            oldValues: { amountHeld: held, status: existing.status },
            newValues: { deductions, refundedAmount: refunded, status: nextStatus, reason: reason ?? null },
            requestId: req.requestId,
          });

          return updatedRes.rows[0];
        }, db);

        res.status(200).json({ data: settled });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
