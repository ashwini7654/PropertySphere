import { MAINTENANCE_PRIORITIES, MAINTENANCE_STATUSES } from '@propertysphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { recordAuditLog } from '../utils/audit.js';
import { forbidden, notFound } from '../utils/errors.js';
import { buildPaginatedResponse, paginationQuerySchema } from '../utils/pagination.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const createMaintenanceSchema = z.object({
  unitId: z.string().uuid(),
  leaseId: z.string().uuid().optional(),
  title: z.string().min(3).max(200),
  description: z.string().min(5).max(2000),
  priority: z.enum(MAINTENANCE_PRIORITIES).default('MEDIUM'),
});

const updateMaintenanceSchema = z.object({
  status: z.enum(MAINTENANCE_STATUSES).optional(),
  assignedTo: z.string().uuid().nullable().optional(),
  estimatedCost: z.number().nonnegative().optional(),
  actualCost: z.number().nonnegative().optional(),
});

export function createMaintenanceRouter(db: DbPool): Router {
  const router = Router();

  router.post(
    '/',
    authenticate,
    requireRole('ACTIVE_TENANT', 'OWNER', 'FACILITY_MANAGER', 'ADMIN'),
    validate({ body: createMaintenanceSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof createMaintenanceSchema>;

        if (req.user!.role === 'ACTIVE_TENANT') {
          const leaseRes = await db.query<{ id: string }>(
            `SELECT id FROM leases
             WHERE unit_id = $1 AND tenant_id = $2 AND status IN ('ACTIVE', 'RENEWED')
             LIMIT 1`,
            [body.unitId, req.user!.id],
          );
          if (leaseRes.rows.length === 0) {
            throw forbidden('You can only report maintenance for your active leased unit');
          }
        }

        const inserted = await db.query<{ id: string }>(
          `INSERT INTO maintenance_requests (
             unit_id, lease_id, reported_by, title, description, priority, status
           ) VALUES ($1, $2, $3, $4, $5, $6, 'OPEN')
           RETURNING id, unit_id, lease_id, reported_by, assigned_to, title, description,
                     priority, status, estimated_cost, actual_cost, resolved_at, created_at, updated_at`,
          [
            body.unitId,
            body.leaseId ?? null,
            req.user!.id,
            body.title,
            body.description,
            body.priority,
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
    requireRole('ACTIVE_TENANT', 'OWNER', 'FACILITY_MANAGER', 'ADMIN'),
    validate({ query: paginationQuerySchema }),
    async (req, res, next) => {
      try {
        const { page, limit } = req.query as unknown as z.infer<typeof paginationQuerySchema>;
        const role = req.user!.role;
        const params: unknown[] = [];
        let where = '';

        if (role === 'ACTIVE_TENANT') {
          params.push(req.user!.id);
          where = `WHERE mr.reported_by = $1`;
        } else if (role === 'FACILITY_MANAGER') {
          params.push(req.user!.id);
          where = `WHERE (mr.assigned_to = $1 OR (mr.assigned_to IS NULL AND mr.status = 'OPEN'))`;
        } else if (role === 'OWNER') {
          params.push(req.user!.id);
          where = `WHERE p.owner_id = $1`;
        }

        const countRes = await db.query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM maintenance_requests mr
           JOIN units u ON u.id = mr.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}`,
          params,
        );
        const total = Number(countRes.rows[0]?.count ?? 0);

        const offset = (page - 1) * limit;
        params.push(limit, offset);
        const rowsRes = await db.query(
          `SELECT mr.id, mr.unit_id, mr.reported_by, mr.assigned_to, mr.title, mr.description,
                  mr.priority, mr.status, mr.estimated_cost, mr.actual_cost, mr.resolved_at,
                  mr.created_at, mr.updated_at, u.unit_number, p.name AS property_name
           FROM maintenance_requests mr
           JOIN units u ON u.id = mr.unit_id
           JOIN properties p ON p.id = u.property_id
           ${where}
           ORDER BY mr.created_at DESC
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
    requireRole('OWNER', 'FACILITY_MANAGER', 'ADMIN'),
    validate({ params: idParamSchema, body: updateMaintenanceSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof updateMaintenanceSchema>;

        const existingRes = await db.query<{
          id: string;
          owner_id: string;
          assigned_to: string | null;
        }>(
          `SELECT mr.id, mr.assigned_to, p.owner_id
           FROM maintenance_requests mr
           JOIN units u ON u.id = mr.unit_id
           JOIN properties p ON p.id = u.property_id
           WHERE mr.id = $1
           LIMIT 1`,
          [id],
        );
        const existing = existingRes.rows[0];
        if (!existing) {
          throw notFound('Maintenance request not found');
        }

        const isOwner = req.user!.role === 'OWNER' && existing.owner_id === req.user!.id;
        const isAssignedFm =
          req.user!.role === 'FACILITY_MANAGER' && existing.assigned_to === req.user!.id;
        if (req.user!.role !== 'ADMIN' && !isOwner && !isAssignedFm) {
          throw forbidden('You are not authorized to update this maintenance request');
        }

        const updates: string[] = [];
        const params: unknown[] = [];

        if (body.status !== undefined) {
          params.push(body.status);
          updates.push(`status = $${params.length}`);
          if (body.status === 'RESOLVED') {
            updates.push('resolved_at = NOW()');
          }
        }
        if (body.assignedTo !== undefined && (req.user!.role === 'OWNER' || req.user!.role === 'ADMIN')) {
          params.push(body.assignedTo);
          updates.push(`assigned_to = $${params.length}`);
        }
        if (body.estimatedCost !== undefined) {
          params.push(body.estimatedCost);
          updates.push(`estimated_cost = $${params.length}`);
        }
        if (body.actualCost !== undefined) {
          params.push(body.actualCost);
          updates.push(`actual_cost = $${params.length}`);
        }

        if (updates.length === 0) {
          res.status(200).json({ data: existing });
          return;
        }

        params.push(id);
        const updated = await db.query(
          `UPDATE maintenance_requests SET ${updates.join(', ')}, updated_at = NOW()
           WHERE id = $${params.length}
           RETURNING *`,
          params,
        );

        await recordAuditLog(db, {
          actorId: req.user!.id,
          action: 'MAINTENANCE_UPDATED',
          entityType: 'MAINTENANCE_REQUEST',
          entityId: id,
          newValues: updated.rows[0],
          requestId: req.requestId,
        });

        res.status(200).json({ data: updated.rows[0] });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
