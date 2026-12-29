import { Router } from 'express';
import { z } from 'zod';
import { withTransaction, type DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const createApplicationSchema = z.object({
  unitId: z.string().uuid(),
  listingId: z.string().uuid().optional(),
  monthlyIncome: z.number().nonnegative(),
  employmentInfo: z.record(z.unknown()).default({}),
  moveInDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const reviewApplicationSchema = z.object({
  status: z.enum(['UNDER_REVIEW', 'APPROVED', 'REJECTED']),
  decisionNotes: z.string().max(1000).optional(),
});

export function createApplicationsRouter(db: DbPool): Router {
  const router = Router();

  router.post(
    '/',
    authenticate,
    requireRole('PROSPECTIVE_TENANT', 'ACTIVE_TENANT'),
    validate({ body: createApplicationSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createApplicationSchema>;
        const unitRes = await db.query<{ id: string }>(
          'SELECT id FROM units WHERE id = $1 LIMIT 1',
          [body.unitId],
        );
        if (unitRes.rows.length === 0) {
          throw notFound('Unit not found');
        }

        const inserted = await db.query<{ id: string }>(
          `INSERT INTO applications (
             unit_id, listing_id, applicant_id, monthly_income,
             employment_info, move_in_date, status
           ) VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'SUBMITTED')
           RETURNING *`,
          [
            body.unitId,
            body.listingId ?? null,
            req.user!.id,
            body.monthlyIncome,
            JSON.stringify(body.employmentInfo),
            body.moveInDate,
          ],
        );

        const created = inserted.rows[0]!;
        await recordAuditLog(db, {
          actorId: req.user!.id,
          action: 'APPLICATION_SUBMITTED',
          entityType: 'APPLICATION',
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

  router.get(
    '/',
    authenticate,
    validate({ query: paginationQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit } = req.query as unknown as z.infer<typeof paginationQuerySchema>;
        const role = req.user!.role;
        const params: unknown[] = [];
        let where = '';

        if (role === 'PROSPECTIVE_TENANT' || role === 'ACTIVE_TENANT') {
          params.push(req.user!.id);
          where = `WHERE a.applicant_id = $1`;
        } else if (role === 'OWNER') {
          params.push(req.user!.id);
          where = `WHERE p.owner_id = $1`;
        } else if (role !== 'ADMIN') {
          throw forbidden('Insufficient permissions to view applications');
        }

        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM applications a
           JOIN units u ON u.id = a.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT a.*, u.unit_number, p.name AS property_name
           FROM applications a
           JOIN units u ON u.id = a.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}
           ORDER BY a.created_at DESC
           LIMIT $${params.length - 1} OFFSET $${params.length}`,
          params,
        );

        res.status(200).json(buildPaginatedResponse(rowsRes.rows, total, page, limit));
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id/withdraw',
    authenticate,
    validate({ params: idParamSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const existingRes = await db.query<{ id: string; applicant_id: string; status: string }>(
          'SELECT id, applicant_id, status FROM applications WHERE id = $1 LIMIT 1',
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Application not found');
        }
        if (existing.applicant_id !== req.user!.id) {
          throw forbidden('You can only withdraw your own application');
        }
        if (!['SUBMITTED', 'UNDER_REVIEW'].includes(existing.status)) {
          throw badRequest('Only submitted or under-review applications can be withdrawn');
        }

        const updated = await db.query(
          `UPDATE applications SET status = 'WITHDRAWN', updated_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [id],
        );
        res.status(200).json({ data: updated.rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id/review',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema, body: reviewApplicationSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof reviewApplicationSchema>;

        const existingRes = await db.query<{
          id: string;
          owner_id: string;
          status: string;
        }>(
          `SELECT a.id, a.status, p.owner_id
           FROM applications a
           JOIN units u ON u.id = a.unit_id
           JOIN properties p ON p.id = u.property_id
           WHERE a.id = $1
           LIMIT 1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Application not found');
        }
        if (req.user!.role !== 'ADMIN' && existing.owner_id !== req.user!.id) {
          throw forbidden('You do not own the property for this application');
        }

        // Explicitly only updates application status; unit remains available until lease activation.
        const updated = await withTransaction(async (client) => {
          const resRow = await client.query(
            `UPDATE applications
             SET status = $1, reviewed_by = $2, decision_notes = $3, updated_at = NOW()
             WHERE id = $4
             RETURNING *`,
            [body.status, req.user!.id, body.decisionNotes ?? null, id],
          );

          await recordAuditLog(client, {
            actorId: req.user!.id,
            action: 'APPLICATION_REVIEWED',
            entityType: 'APPLICATION',
            entityId: id,
            oldValues: { status: existing.status },
            newValues: { status: body.status, decisionNotes: body.decisionNotes ?? null },
            requestId: req.requestId,
          });

          return resRow.rows[0];
        }, db);

        res.status(200).json({ data: updated });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
