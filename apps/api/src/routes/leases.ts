import { Router } from 'express';
import { z } from 'zod';
import { withTransaction, type DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const createDraftLeaseSchema = z
  .object({
    unitId: z.string().uuid(),
    applicationId: z.string().uuid().optional(),
    tenantId: z.string().uuid(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    monthlyRent: z.number().positive(),
    depositAmount: z.number().nonnegative(),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: 'endDate must be after startDate',
    path: ['endDate'],
  });

export function createLeasesRouter(db: DbPool): Router {
  const router = Router();

  router.get(
    '/',
    authenticate,
    requireRole('OWNER', 'ACTIVE_TENANT', 'PROSPECTIVE_TENANT', 'ADMIN'),
    validate({ query: paginationQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit } = req.query as unknown as z.infer<typeof paginationQuerySchema>;
        const role = req.user!.role;
        const params: unknown[] = [];
        let where = '';

        if (role === 'OWNER') {
          params.push(req.user!.id);
          where = 'WHERE l.owner_id = $1';
        } else if (role === 'ACTIVE_TENANT' || role === 'PROSPECTIVE_TENANT') {
          params.push(req.user!.id);
          where = 'WHERE l.tenant_id = $1';
        }

        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count FROM leases l ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT l.*, u.unit_number, p.name AS property_name
           FROM leases l
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}
           ORDER BY l.created_at DESC
           LIMIT $${params.length - 1} OFFSET $${params.length}`,
          params,
        );

        res.status(200).json(buildPaginatedResponse(rowsRes.rows, total, page, limit));
      } catch (error) {
        next(error);
      }
    },
  );

  router.get(
    '/:id',
    authenticate,
    requireRole('OWNER', 'ACTIVE_TENANT', 'PROSPECTIVE_TENANT', 'ADMIN'),
    validate({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const result = await db.query<{
          id: string;
          owner_id: string;
          tenant_id: string;
        }>(
          `SELECT l.*, u.unit_number, p.name AS property_name
           FROM leases l
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           WHERE l.id = $1
           LIMIT 1`,
          [id],
        );
        const lease = result.rows[0];
        if (!lease) {
          throw notFound('Lease not found');
        }

        const isParty = lease.owner_id === req.user!.id || lease.tenant_id === req.user!.id;
        if (req.user!.role !== 'ADMIN' && !isParty) {
          throw forbidden('You are not authorized to view this lease');
        }

        res.status(200).json({ data: lease });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ body: createDraftLeaseSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createDraftLeaseSchema>;
        const unitRes = await db.query<{ owner_id: string }>(
          `SELECT p.owner_id
           FROM units u
           JOIN properties p ON p.id = u.property_id
           WHERE u.id = $1
           LIMIT 1`,
          [body.unitId],
        );
        const unit = unitRes.rows[0];
        if (!unit) {
          throw notFound('Unit not found');
        }
        if (req.user!.role !== 'ADMIN' && unit.owner_id !== req.user!.id) {
          throw forbidden('You do not own this unit');
        }

        const inserted = await db.query<{ id: string }>(
          `INSERT INTO leases (
             unit_id, application_id, tenant_id, owner_id,
             start_date, end_date, monthly_rent, deposit_amount, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'DRAFT')
           RETURNING *`,
          [
            body.unitId,
            body.applicationId ?? null,
            body.tenantId,
            unit.owner_id,
            body.startDate,
            body.endDate,
            body.monthlyRent,
            body.depositAmount,
          ],
        );

        const created = inserted.rows[0]!;
        await recordAuditLog(db, {
          actorId: req.user!.id,
          action: 'LEASE_DRAFT_CREATED',
          entityType: 'LEASE',
          entityId: created.id,
          newValues: created,
          requestId: req.requestId,
        });

        res.status(201).json({ data: created });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/:id/activate',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;

        const activated = await withTransaction(async (client) => {
          const leaseRes = await client.query<{
            id: string;
            unit_id: string;
            owner_id: string;
            status: string;
          }>('SELECT * FROM leases WHERE id = $1 LIMIT 1', [id]);
          const lease = leaseRes.rows[0];
          if (!lease) {
            throw notFound('Lease not found');
          }
          if (req.user!.role !== 'ADMIN' && lease.owner_id !== req.user!.id) {
            throw forbidden('You do not own this lease');
          }
          if (!['DRAFT', 'PENDING_SIGNATURE'].includes(lease.status)) {
            throw badRequest('Only draft or pending-signature leases can be activated');
          }

          // Lock the unit row before activating to serialize concurrent lease activations.
          await client.query('SELECT id, status FROM units WHERE id = $1 FOR UPDATE', [
            lease.unit_id,
          ]);

          // ex_no_overlapping_active_leases (23P01) rejects overlapping active/renewed leases.
          const updatedLeaseRes = await client.query(
            `UPDATE leases
             SET status = 'ACTIVE',
                 signed_at = COALESCE(signed_at, NOW()),
                 activated_at = NOW(),
                 updated_at = NOW()
             WHERE id = $1
             RETURNING *`,
            [id],
          );

          await client.query(
            `UPDATE units SET status = 'OCCUPIED', updated_at = NOW() WHERE id = $1`,
            [lease.unit_id],
          );

          await recordAuditLog(client, {
            actorId: req.user!.id,
            action: 'LEASE_ACTIVATED',
            entityType: 'LEASE',
            entityId: id,
            oldValues: { status: lease.status },
            newValues: { status: 'ACTIVE' },
            requestId: req.requestId,
          });

          return updatedLeaseRes.rows[0];
        }, db);

        res.status(200).json({ data: activated });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
