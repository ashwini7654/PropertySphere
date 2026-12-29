import { APPLICATION_STATUSES, MAINTENANCE_STATUSES } from '@propertysphere/shared';
import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  activateSignedLease,
  renewLease,
  transitionApplication,
  transitionMaintenanceTicket,
} from '../services/lifecycle.js';

const idParamSchema = z.object({ id: z.string().uuid() });

const applicationTransitionSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
  decisionNotes: z.string().max(1000).optional(),
});

const activateLeaseSchema = z.object({
  signatureEnvelopeId: z.string().min(4).max(128),
});

const renewLeaseSchema = z.object({
  newStartDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  newEndDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  monthlyRent: z.number().positive(),
});

const maintenanceTransitionSchema = z.object({
  status: z.enum(MAINTENANCE_STATUSES),
  assignedTo: z.string().uuid().optional(),
  actualCost: z.number().nonnegative().optional(),
});

export function createLifecycleRouter(db: DbPool): Router {
  const router = Router();

  router.patch(
    '/applications/:id/transition',
    authenticate,
    validate({ params: idParamSchema, body: applicationTransitionSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof applicationTransitionSchema>;
        const updated = await transitionApplication(db, {
          applicationId: id,
          nextStatus: body.status,
          actorId: req.user!.id,
          isAdmin: req.user!.role === 'ADMIN',
          decisionNotes: body.decisionNotes,
          requestId: req.requestId,
        });
        res.status(200).json({ data: updated });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/leases/:id/activate',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema, body: activateLeaseSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const { signatureEnvelopeId } = req.body as z.infer<typeof activateLeaseSchema>;
        const result = await activateSignedLease(db, {
          leaseId: id,
          actorId: req.user!.id,
          isAdmin: req.user!.role === 'ADMIN',
          signatureEnvelopeId,
          requestId: req.requestId,
        });
        res.status(200).json({ data: result.lease, schedulesGenerated: result.schedulesGenerated });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/leases/:id/renew',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ params: idParamSchema, body: renewLeaseSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof renewLeaseSchema>;
        const renewed = await renewLease(db, {
          leaseId: id,
          actorId: req.user!.id,
          isAdmin: req.user!.role === 'ADMIN',
          newStartDate: body.newStartDate,
          newEndDate: body.newEndDate,
          monthlyRent: body.monthlyRent,
          requestId: req.requestId,
        });
        res.status(201).json({ data: renewed });
      } catch (error) {
        next(error);
      }
    },
  );

  router.patch(
    '/maintenance/:id/transition',
    authenticate,
    requireRole('OWNER', 'FACILITY_MANAGER', 'ADMIN'),
    validate({ params: idParamSchema, body: maintenanceTransitionSchema }),
    async (req, res, next) => {
      try {
        const { id } = req.params as z.infer<typeof idParamSchema>;
        const body = req.body as z.infer<typeof maintenanceTransitionSchema>;
        const updated = await transitionMaintenanceTicket(db, {
          ticketId: id,
          nextStatus: body.status,
          actorId: req.user!.id,
          actorRole: req.user!.role,
          assignedTo: body.assignedTo,
          actualCost: body.actualCost,
          requestId: req.requestId,
        });
        res.status(200).json({ data: updated });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
