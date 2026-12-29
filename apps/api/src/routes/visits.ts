import { VISIT_STATUSES } from '@propertysphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const createVisitSchema = z.object({
  listingId: z.string().uuid(),
  inquiryId: z.string().uuid().optional(),
  scheduledAt: z.string().datetime(),
  notes: z.string().max(1000).optional(),
});

const updateVisitSchema = z.object({
  status: z.enum(VISIT_STATUSES).optional(),
  scheduledAt: z.string().datetime().optional(),
  notes: z.string().max(1000).optional(),
});

export function createVisitsRouter(db: DbPool): Router {
  const router = Router();

  router.post(
    '/',
    authenticate,
    requireRole('PROSPECTIVE_TENANT', 'ACTIVE_TENANT'),
    validate({ body: createVisitSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createVisitSchema>;
        const listingRes = await db.query<{ id: string; broker_id: string | null }>(
          'SELECT id, broker_id FROM listings WHERE id = $1 LIMIT 1',
          [body.listingId],
        );
        const listing = listingRes.rows[0];
        if (!listing) {
          throw notFound('Listing not found');
        }

        const inserted = await db.query(
          `INSERT INTO site_visits (
             inquiry_id, listing_id, broker_id, visitor_id, scheduled_at, status, notes
           ) VALUES ($1, $2, $3, $4, $5, 'SCHEDULED', $6)
           RETURNING *`,
          [
            body.inquiryId ?? null,
            body.listingId,
            listing.broker_id,
            req.user!.id,
            body.scheduledAt,
            body.notes ?? null,
          ],
        );
        res.status(201).json({ data: inserted.rows[0] });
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
          where = `WHERE sv.visitor_id = $1`;
        } else if (role === 'OWNER') {
          params.push(req.user!.id);
          where = `WHERE p.owner_id = $1`;
        } else if (role === 'BROKER') {
          params.push(req.user!.id);
          where = `WHERE (sv.broker_id = $1 OR l.broker_id = $1)`;
        } else if (role !== 'ADMIN') {
          throw forbidden('Insufficient permissions to view site visits');
        }

        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM site_visits sv
           JOIN listings l ON l.id = sv.listing_id
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT sv.*, l.title AS listing_title
           FROM site_visits sv
           JOIN listings l ON l.id = sv.listing_id
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}
           ORDER BY sv.scheduled_at DESC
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
    '/:id',
    authenticate,
    requireRole('OWNER', 'BROKER', 'ADMIN'),
    validate({ params: idParamSchema, body: updateVisitSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof updateVisitSchema>;

        const existingRes = await db.query<{
          owner_id: string;
          broker_id: string | null;
          listing_broker_id: string | null;
        }>(
          `SELECT p.owner_id, sv.broker_id, l.broker_id AS listing_broker_id
           FROM site_visits sv
           JOIN listings l ON l.id = sv.listing_id
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           WHERE sv.id = $1
           LIMIT 1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Site visit not found');
        }

        const isOwner = req.user!.role === 'OWNER' && existing.owner_id === req.user!.id;
        const isBroker =
          req.user!.role === 'BROKER' &&
          (existing.broker_id === req.user!.id || existing.listing_broker_id === req.user!.id);
        if (req.user!.role !== 'ADMIN' && !isOwner && !isBroker) {
          throw forbidden('You are not authorized to update this site visit');
        }

        const updates: string[] = [];
        const params: unknown[] = [];
        if (body.status !== undefined) {
          params.push(body.status);
          updates.push(`status = $${params.length}`);
        }
        if (body.scheduledAt !== undefined) {
          params.push(body.scheduledAt);
          updates.push(`scheduled_at = $${params.length}`);
        }
        if (body.notes !== undefined) {
          params.push(body.notes);
          updates.push(`notes = $${params.length}`);
        }

        if (updates.length === 0) {
          res.status(200).json({ data: existing });
          return;
        }

        params.push(id);
        const updated = await db.query(
          `UPDATE site_visits SET ${updates.join(', ')} WHERE id = $${params.length} RETURNING *`,
          params,
        );
        res.status(200).json({ data: updated.rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
