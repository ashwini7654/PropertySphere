import { INQUIRY_STATUSES } from '@propertysphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const createInquirySchema = z.object({
  listingId: z.string().uuid(),
  message: z.string().min(5).max(2000),
});

const updateInquirySchema = z.object({
  status: z.enum(INQUIRY_STATUSES),
});

export function createInquiriesRouter(db: DbPool): Router {
  const router = Router();

  router.post(
    '/',
    authenticate,
    requireRole('PROSPECTIVE_TENANT', 'ACTIVE_TENANT'),
    validate({ body: createInquirySchema }),
    async (req, res, next) => {
      try {
        const { listingId, message } = req.body as z.infer<typeof createInquirySchema>;
        const listingRes = await db.query<{ id: string }>(
          'SELECT id FROM listings WHERE id = $1 LIMIT 1',
          [listingId],
        );
        if (listingRes.rows.length === 0) {
          throw notFound('Listing not found');
        }

        const inserted = await db.query(
          `INSERT INTO inquiries (listing_id, prospective_tenant_id, message, status)
           VALUES ($1, $2, $3, 'OPEN')
           RETURNING *`,
          [listingId, req.user!.id, message],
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
          where = `WHERE i.prospective_tenant_id = $1`;
        } else if (role === 'OWNER') {
          params.push(req.user!.id);
          where = `WHERE p.owner_id = $1`;
        } else if (role === 'BROKER') {
          params.push(req.user!.id);
          where = `WHERE l.broker_id = $1`;
        } else if (role !== 'ADMIN') {
          throw forbidden('Insufficient permissions to view inquiries');
        }

        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM inquiries i
           JOIN listings l ON l.id = i.listing_id
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT i.*, l.title AS listing_title
           FROM inquiries i
           JOIN listings l ON l.id = i.listing_id
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}
           ORDER BY i.created_at DESC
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
    validate({ params: idParamSchema, body: updateInquirySchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const { status } = req.body as z.infer<typeof updateInquirySchema>;

        const existingRes = await db.query<{ owner_id: string; broker_id: string | null }>(
          `SELECT p.owner_id, l.broker_id
           FROM inquiries i
           JOIN listings l ON l.id = i.listing_id
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           WHERE i.id = $1
           LIMIT 1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Inquiry not found');
        }

        const isOwner = req.user!.role === 'OWNER' && existing.owner_id === req.user!.id;
        const isBroker = req.user!.role === 'BROKER' && existing.broker_id === req.user!.id;
        if (req.user!.role !== 'ADMIN' && !isOwner && !isBroker) {
          throw forbidden('You are not authorized to update this inquiry');
        }

        const updated = await db.query(
          `UPDATE inquiries SET status = $1, updated_at = NOW()
           WHERE id = $2
           RETURNING *`,
          [status, id],
        );
        res.status(200).json({ data: updated.rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
