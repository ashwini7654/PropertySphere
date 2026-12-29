import { LISTING_STATUSES, type ListingStatus } from '@propertysphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import { withTransaction, type DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const listListingsQuerySchema = paginationQuerySchema.extend({
  city: z.string().min(1).optional(),
  status: z.enum(LISTING_STATUSES).default('ACTIVE'),
  minRent: z.coerce.number().nonnegative().optional(),
  maxRent: z.coerce.number().positive().optional(),
  bedrooms: z.coerce.number().int().nonnegative().optional(),
});

const createListingSchema = z.object({
  unitId: z.string().uuid(),
  brokerId: z.string().uuid().optional(),
  title: z.string().min(3).max(200),
  description: z.string().max(3000).optional(),
  monthlyRent: z.number().positive(),
  depositAmount: z.number().nonnegative(),
  availableFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(LISTING_STATUSES).default('DRAFT'),
});

const updateListingSchema = z.object({
  title: z.string().min(3).max(200).optional(),
  description: z.string().max(3000).optional(),
  monthlyRent: z.number().positive().optional(),
  depositAmount: z.number().nonnegative().optional(),
  availableFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  status: z.enum(LISTING_STATUSES).optional(),
  reason: z.string().max(500).optional(),
});

export function createListingsRouter(db: DbPool): Router {
  const router = Router();

  router.get('/', validate({ query: listListingsQuerySchema }), async (req, res, next) => {
    try {
      const { page, limit, city, status, minRent, maxRent, bedrooms } =
        req.query as unknown as z.infer<typeof listListingsQuerySchema>;

      const conditions: string[] = ['l.status = $1'];
      const params: unknown[] = [status];

      if (city) {
        params.push(city);
        conditions.push(`LOWER(p.city) = LOWER($${params.length})`);
      }
      if (minRent !== undefined) {
        params.push(minRent);
        conditions.push(`l.monthly_rent >= $${params.length}`);
      }
      if (maxRent !== undefined) {
        params.push(maxRent);
        conditions.push(`l.monthly_rent <= $${params.length}`);
      }
      if (bedrooms !== undefined) {
        params.push(bedrooms);
        conditions.push(`u.bedrooms = $${params.length}`);
      }

      const where = `WHERE ${conditions.join(' AND ')}`;
      const countRes = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM listings l
         JOIN units u ON u.id = l.unit_id
         JOIN properties p ON p.id = u.property_id
         ${where}`,
        params,
      );
      const total = Number(countRes.rows[0]?.count ?? 0);

      const offset = (page - 1) * limit;
      params.push(limit, offset);
      const rowsRes = await db.query(
        `SELECT l.*, u.unit_number, u.bedrooms, u.bathrooms, u.area_sqft,
                p.name AS property_name, p.city, p.state
         FROM listings l
         JOIN units u ON u.id = l.unit_id
         JOIN properties p ON p.id = u.property_id
         ${where}
         ORDER BY l.published_at DESC NULLS LAST, l.created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      res.status(200).json(buildPaginatedResponse(rowsRes.rows, total, page, limit));
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', validate({ params: idParamSchema }), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof idParamSchema>;
      const result = await db.query(
        `SELECT l.*, u.unit_number, u.bedrooms, u.bathrooms, u.area_sqft,
                p.owner_id, p.name AS property_name, p.city, p.state
         FROM listings l
         JOIN units u ON u.id = l.unit_id
         JOIN properties p ON p.id = u.property_id
         WHERE l.id = $1
         LIMIT 1`,
        [id],
      );
      if (result.rows.length === 0) {
        throw notFound('Listing not found');
      }
      res.status(200).json({ data: result.rows[0] });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/',
    authenticate,
    requireRole('OWNER', 'BROKER', 'ADMIN'),
    validate({ body: createListingSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createListingSchema>;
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
        if (req.user!.role === 'OWNER' && unit.owner_id !== req.user!.id) {
          throw forbidden('You do not own this unit');
        }

        const brokerId =
          req.user!.role === 'BROKER' ? req.user!.id : (body.brokerId ?? null);

        const created = await withTransaction(async (client) => {
          const inserted = await client.query<{ id: string }>(
            `INSERT INTO listings (
               unit_id, broker_id, title, description, monthly_rent,
               deposit_amount, available_from, status, published_at
             ) VALUES (
               $1, $2, $3, $4, $5, $6, $7, $8,
               CASE WHEN $8 = 'ACTIVE' THEN NOW() ELSE NULL END
             )
             RETURNING *`,
            [
              body.unitId,
              brokerId,
              body.title,
              body.description ?? null,
              body.monthlyRent,
              body.depositAmount,
              body.availableFrom,
              body.status,
            ],
          );
          const listing = inserted.rows[0]!;

          await client.query(
            `INSERT INTO listing_history (
               listing_id, changed_by, old_status, new_status, old_rent, new_rent, reason
             ) VALUES ($1, $2, NULL, $3, NULL, $4, 'Initial listing created')`,
            [listing.id, req.user!.id, body.status, body.monthlyRent],
          );

          await recordAuditLog(client, {
            actorId: req.user!.id,
            action: 'LISTING_CREATED',
            entityType: 'LISTING',
            entityId: listing.id,
            newValues: listing,
            requestId: req.requestId,
          });

          return listing;
        }, db);

        res.status(201).json({ data: created });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id',
    authenticate,
    requireRole('OWNER', 'BROKER', 'ADMIN'),
    validate({ params: idParamSchema, body: updateListingSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof updateListingSchema>;

        const existingRes = await db.query<{
          id: string;
          owner_id: string;
          broker_id: string | null;
          status: ListingStatus;
          monthly_rent: string;
        }>(
          `SELECT l.*, p.owner_id
           FROM listings l
           JOIN units u ON u.id = l.unit_id
           JOIN properties p ON p.id = u.property_id
           WHERE l.id = $1
           LIMIT 1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Listing not found');
        }

        const isOwner = req.user!.role === 'OWNER' && existing.owner_id === req.user!.id;
        const isAssignedBroker =
          req.user!.role === 'BROKER' && existing.broker_id === req.user!.id;
        if (req.user!.role !== 'ADMIN' && !isOwner && !isAssignedBroker) {
          throw forbidden('You are not authorized to modify this listing');
        }

        const updated = await withTransaction(async (client) => {
          const fieldMap: Record<string, string> = {
            title: 'title',
            description: 'description',
            monthlyRent: 'monthly_rent',
            depositAmount: 'deposit_amount',
            availableFrom: 'available_from',
            status: 'status',
          };

          const updates: string[] = [];
          const params: unknown[] = [];
          for (const [key, col] of Object.entries(fieldMap)) {
            const val = (body as Record<string, unknown>)[key];
            if (val !== undefined) {
              params.push(val);
              updates.push(`${col} = $${params.length}`);
            }
          }

          if (body.status === 'ACTIVE' && existing.status !== 'ACTIVE') {
            updates.push('published_at = COALESCE(published_at, NOW())');
          }

          if (updates.length === 0) {
            return existing;
          }

          params.push(id);
          const updateRes = await client.query(
            `UPDATE listings SET ${updates.join(', ')}, updated_at = NOW()
             WHERE id = $${params.length}
             RETURNING *`,
            params,
          );
          const nextRow = updateRes.rows[0]!;

          const statusChanged = body.status !== undefined && body.status !== existing.status;
          const rentChanged =
            body.monthlyRent !== undefined &&
            Number(body.monthlyRent) !== Number(existing.monthly_rent);

          if (statusChanged || rentChanged) {
            await client.query(
              `INSERT INTO listing_history (
                 listing_id, changed_by, old_status, new_status, old_rent, new_rent, reason
               ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                id,
                req.user!.id,
                existing.status,
                body.status ?? existing.status,
                Number(existing.monthly_rent),
                body.monthlyRent ?? Number(existing.monthly_rent),
                body.reason ?? null,
              ],
            );
          }

          await recordAuditLog(client, {
            actorId: req.user!.id,
            action: 'LISTING_UPDATED',
            entityType: 'LISTING',
            entityId: id,
            oldValues: existing,
            newValues: nextRow,
            requestId: req.requestId,
          });

          return nextRow;
        }, db);

        res.status(200).json({ data: updated });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
