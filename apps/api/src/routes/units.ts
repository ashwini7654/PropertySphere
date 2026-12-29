import { UNIT_STATUSES } from '@propertysphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const listUnitsQuerySchema = paginationQuerySchema.extend({
  propertyId: z.string().uuid().optional(),
  city: z.string().min(1).optional(),
  status: z.enum(UNIT_STATUSES).optional(),
  minRent: z.coerce.number().nonnegative().optional(),
  maxRent: z.coerce.number().positive().optional(),
  bedrooms: z.coerce.number().int().nonnegative().optional(),
});

const createUnitSchema = z.object({
  propertyId: z.string().uuid(),
  unitNumber: z.string().min(1).max(30),
  floor: z.number().int().default(0),
  bedrooms: z.number().int().min(0).default(1),
  bathrooms: z.number().min(0).default(1),
  areaSqft: z.number().int().positive(),
  baseRent: z.number().nonnegative(),
  securityDeposit: z.number().nonnegative(),
  status: z.enum(UNIT_STATUSES).default('AVAILABLE'),
});

const updateUnitSchema = createUnitSchema.omit({ propertyId: true }).partial();

export function createUnitsRouter(db: DbPool): Router {
  const router = Router();

  router.get('/', validate({ query: listUnitsQuerySchema }), async (req, res, next) => {
    try {
      const { page, limit, propertyId, city, status, minRent, maxRent, bedrooms } =
        req.query as unknown as z.infer<typeof listUnitsQuerySchema>;

      const conditions: string[] = [];
      const params: unknown[] = [];

      if (propertyId) {
        params.push(propertyId);
        conditions.push(`u.property_id = $${params.length}`);
      }
      if (city) {
        params.push(city);
        conditions.push(`LOWER(p.city) = LOWER($${params.length})`);
      }
      if (status) {
        params.push(status);
        conditions.push(`u.status = $${params.length}`);
      }
      if (minRent !== undefined) {
        params.push(minRent);
        conditions.push(`u.base_rent >= $${params.length}`);
      }
      if (maxRent !== undefined) {
        params.push(maxRent);
        conditions.push(`u.base_rent <= $${params.length}`);
      }
      if (bedrooms !== undefined) {
        params.push(bedrooms);
        conditions.push(`u.bedrooms = $${params.length}`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRes = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count
         FROM units u
         JOIN properties p ON p.id = u.property_id
         ${where}`,
        params,
      );
      const total = Number(countRes.rows[0]?.count ?? 0);

      const offset = (page - 1) * limit;
      params.push(limit, offset);
      const rowsRes = await db.query(
        `SELECT u.*, p.name AS property_name, p.city AS property_city
         FROM units u
         JOIN properties p ON p.id = u.property_id
         ${where}
         ORDER BY u.created_at DESC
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
        `SELECT u.*, p.owner_id, p.name AS property_name, p.city AS property_city
         FROM units u
         JOIN properties p ON p.id = u.property_id
         WHERE u.id = $1
         LIMIT 1`,
        [id],
      );
      if (result.rows.length === 0) {
        throw notFound('Unit not found');
      }
      res.status(200).json({ data: result.rows[0] });
    } catch (error) {
      next(error);
    }
  });

  router.post(
    '/',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ body: createUnitSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createUnitSchema>;
        const propRes = await db.query<{ owner_id: string }>(
          'SELECT owner_id FROM properties WHERE id = $1 LIMIT 1',
          [body.propertyId],
        );
        const prop = propRes.rows[0];
        if (!prop) {
          throw notFound('Property not found');
        }
        if (req.user!.role !== 'ADMIN' && prop.owner_id !== req.user!.id) {
          throw forbidden('You do not own the parent property');
        }

        const inserted = await db.query(
          `INSERT INTO units (
             property_id, unit_number, floor, bedrooms, bathrooms,
             area_sqft, base_rent, security_deposit, status
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING *`,
          [
            body.propertyId,
            body.unitNumber,
            body.floor,
            body.bedrooms,
            body.bathrooms,
            body.areaSqft,
            body.baseRent,
            body.securityDeposit,
            body.status,
          ],
        );

        res.status(201).json({ data: inserted.rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/:id',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema, body: updateUnitSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof updateUnitSchema>;

        const existingRes = await db.query<{ id: string; owner_id: string }>(
          `SELECT u.*, p.owner_id
           FROM units u
           JOIN properties p ON p.id = u.property_id
           WHERE u.id = $1
           LIMIT 1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Unit not found');
        }
        if (req.user!.role !== 'ADMIN' && existing.owner_id !== req.user!.id) {
          throw forbidden('You do not own this unit');
        }

        const fieldMap: Record<string, string> = {
          unitNumber: 'unit_number',
          floor: 'floor',
          bedrooms: 'bedrooms',
          bathrooms: 'bathrooms',
          areaSqft: 'area_sqft',
          baseRent: 'base_rent',
          securityDeposit: 'security_deposit',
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

        if (updates.length === 0) {
          res.status(200).json({ data: existing });
          return;
        }

        params.push(id);
        const updated = await db.query(
          `UPDATE units SET ${updates.join(', ')}, updated_at = NOW()
           WHERE id = $${params.length}
           RETURNING *`,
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
