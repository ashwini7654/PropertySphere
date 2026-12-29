import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const listPropertiesQuerySchema = paginationQuerySchema.extend({
  city: z.string().min(1).optional(),
  propertyType: z.string().min(1).optional(),
  ownerId: z.string().uuid().optional(),
});

const createPropertySchema = z.object({
  name: z.string().min(2).max(160),
  addressLine1: z.string().min(3).max(255),
  city: z.string().min(2).max(100),
  state: z.string().min(2).max(100),
  postalCode: z.string().min(3).max(20),
  country: z.string().length(2).default('IN'),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  propertyType: z.string().min(2).max(50),
  totalUnits: z.number().int().min(0),
  description: z.string().max(2000).optional(),
  ownerId: z.string().uuid().optional(),
});

const updatePropertySchema = createPropertySchema.omit({ ownerId: true }).partial();

export function createPropertiesRouter(db: DbPool): Router {
  const router = Router();

  router.get('/', validate({ query: listPropertiesQuerySchema }), async (req, res, next) => {
    try {
      const { page, limit, city, propertyType, ownerId } = req.query as unknown as z.infer<
        typeof listPropertiesQuerySchema
      >;
      const conditions: string[] = [];
      const params: unknown[] = [];

      if (city) {
        params.push(city);
        conditions.push(`LOWER(city) = LOWER($${params.length})`);
      }
      if (propertyType) {
        params.push(propertyType);
        conditions.push(`LOWER(property_type) = LOWER($${params.length})`);
      }
      if (ownerId) {
        params.push(ownerId);
        conditions.push(`owner_id = $${params.length}`);
      }

      const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const countRes = await db.query<{ count: string }>(
        `SELECT COUNT(*)::text AS count FROM properties ${where}`,
        params,
      );
      const total = Number(countRes.rows[0]?.count ?? 0);

      const offset = (page - 1) * limit;
      params.push(limit, offset);
      const listRes = await db.query(
        `SELECT id, owner_id, name, address_line1, city, state, postal_code, country,
                latitude, longitude, property_type, total_units, description, created_at, updated_at
         FROM properties ${where}
         ORDER BY created_at DESC
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

      res.status(200).json(buildPaginatedResponse(listRes.rows, total, page, limit));
    } catch (error) {
      next(error);
    }
  });

  router.get('/:id', validate({ params: idParamSchema }), async (req, res, next) => {
    try {
      const { id } = req.params as z.infer<typeof idParamSchema>;
      const result = await db.query(
        `SELECT id, owner_id, name, address_line1, city, state, postal_code, country,
                latitude, longitude, property_type, total_units, description, created_at, updated_at
         FROM properties WHERE id = $1 LIMIT 1`,
        [id],
      );
      if (result.rows.length === 0) {
        throw notFound('Property not found');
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
    validate({ body: createPropertySchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createPropertySchema>;
        const ownerId =
          req.user!.role === 'ADMIN' && body.ownerId ? body.ownerId : req.user!.id;

        const inserted = await db.query<{ id: string }>(
          `INSERT INTO properties (
             owner_id, name, address_line1, city, state, postal_code, country,
             latitude, longitude, property_type, total_units, description
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
           RETURNING *`,
          [
            ownerId,
            body.name,
            body.addressLine1,
            body.city,
            body.state,
            body.postalCode,
            body.country,
            body.latitude ?? null,
            body.longitude ?? null,
            body.propertyType,
            body.totalUnits,
            body.description ?? null,
          ],
        );

        const created = inserted.rows[0]!;
        await recordAuditLog(db, {
          actorId: req.user!.id,
          action: 'PROPERTY_CREATED',
          entityType: 'PROPERTY',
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

  router.patch(
    '/:id',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema, body: updatePropertySchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof updatePropertySchema>;

        const existingRes = await db.query<{ id: string; owner_id: string }>(
          'SELECT * FROM properties WHERE id = $1 LIMIT 1',
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Property not found');
        }
        if (req.user!.role !== 'ADMIN' && existing.owner_id !== req.user!.id) {
          throw forbidden('You do not own this property');
        }

        const fieldMap: Record<string, string> = {
          name: 'name',
          addressLine1: 'address_line1',
          city: 'city',
          state: 'state',
          postalCode: 'postal_code',
          country: 'country',
          latitude: 'latitude',
          longitude: 'longitude',
          propertyType: 'property_type',
          totalUnits: 'total_units',
          description: 'description',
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
        const updatedRes = await db.query(
          `UPDATE properties SET ${updates.join(', ')}, updated_at = NOW()
           WHERE id = $${params.length}
           RETURNING *`,
          params,
        );

        await recordAuditLog(db, {
          actorId: req.user!.id,
          action: 'PROPERTY_UPDATED',
          entityType: 'PROPERTY',
          entityId: id,
          oldValues: existing,
          newValues: updatedRes.rows[0],
          requestId: req.requestId,
        });

        res.status(200).json({ data: updatedRes.rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
