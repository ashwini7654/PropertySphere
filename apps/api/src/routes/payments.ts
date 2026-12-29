import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { withTransaction, type DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const querySchema = paginationQuerySchema.extend({
  leaseId: z.string().uuid().optional(),
});

const createPaymentSchema = z.object({
  leaseId: z.string().uuid(),
  rentScheduleId: z.string().uuid().optional(),
  depositId: z.string().uuid().optional(),
  amount: z.number().positive(),
  currency: z.string().length(3).default('INR'),
  idempotencyKey: z.string().min(8).max(128),
});

export function createPaymentsRouter(db: DbPool): Router {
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
          conditions.push(`pay.lease_id = $${params.length}`);
        }
        if (req.user!.role === 'OWNER') {
          params.push(req.user!.id);
          conditions.push(`(l.owner_id = $${params.length} OR pay.payer_id = $${params.length})`);
        } else if (req.user!.role === 'ACTIVE_TENANT') {
          params.push(req.user!.id);
          conditions.push(`(l.tenant_id = $${params.length} OR pay.payer_id = $${params.length})`);
        }

        const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM payments pay
           LEFT JOIN leases l ON l.id = pay.lease_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT pay.*
           FROM payments pay
           LEFT JOIN leases l ON l.id = pay.lease_id
           ${where}
           ORDER BY pay.created_at DESC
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
    '/',
    authenticate,
    requireRole('ACTIVE_TENANT', 'OWNER', 'ADMIN'),
    validate({ body: createPaymentSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createPaymentSchema>;

        const existingRes = await db.query(
          'SELECT * FROM payments WHERE idempotency_key = $1 LIMIT 1',
          [body.idempotencyKey],
        );
        if (existingRes.rows.length > 0) {
          res.status(200).json({ data: existingRes.rows[0], idempotentReplay: true });
          return;
        }

        const leaseRes = await db.query<{ id: string; tenant_id: string; owner_id: string }>(
          'SELECT id, tenant_id, owner_id FROM leases WHERE id = $1 LIMIT 1',
          [body.leaseId],
        );
        const lease = leaseRes.rows[0];
        if (!lease) {
          throw notFound('Lease not found');
        }
        const isParty = lease.tenant_id === req.user!.id || lease.owner_id === req.user!.id;
        if (req.user!.role !== 'ADMIN' && !isParty) {
          throw forbidden('You are not authorized to record a payment for this lease');
        }

        const created = await withTransaction(async (client) => {
          const providerRef = `sbx_pay_${crypto.randomUUID().slice(0, 12)}`;
          const payRes = await client.query<{ id: string }>(
            `INSERT INTO payments (
               lease_id, rent_schedule_id, deposit_id, payer_id,
               amount, currency, idempotency_key, provider_ref, status, paid_at
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'SUCCEEDED', NOW())
             RETURNING *`,
            [
              body.leaseId,
              body.rentScheduleId ?? null,
              body.depositId ?? null,
              req.user!.id,
              body.amount,
              body.currency,
              body.idempotencyKey,
              providerRef,
            ],
          );

          if (body.rentScheduleId) {
            await client.query(
              `UPDATE rent_schedules
               SET amount_paid = amount_paid + $1,
                   status = CASE
                     WHEN amount_paid + $1 >= amount_due THEN 'PAID'::rent_status
                     ELSE 'PARTIAL'::rent_status
                   END
               WHERE id = $2 AND lease_id = $3`,
              [body.amount, body.rentScheduleId, body.leaseId],
            );
          }

          await recordAuditLog(client, {
            actorId: req.user!.id,
            action: 'PAYMENT_RECORDED',
            entityType: 'PAYMENT',
            entityId: payRes.rows[0]!.id,
            newValues: payRes.rows[0],
            requestId: req.requestId,
          });

          return payRes.rows[0];
        }, db);

        res.status(201).json({ data: created, idempotentReplay: false });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
