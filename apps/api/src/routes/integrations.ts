import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { createSandboxEnvelope } from '../integrations/esignAdapter.js';
import { geocodeSandbox } from '../integrations/mapsAdapter.js';
import { createSandboxPaymentIntent } from '../integrations/paymentAdapter.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { markLeasePendingSignature } from '../services/lifecycle.js';

const esignEnvelopeSchema = z.object({
  leaseId: z.string().uuid(),
  signerEmail: z.string().email(),
  signerName: z.string().min(2).max(120),
});

const paymentIntentSchema = z.object({
  leaseId: z.string().uuid(),
  amount: z.number().positive(),
  currency: z.string().length(3).default('INR'),
  idempotencyKey: z.string().min(8).max(128),
});

const geocodeSchema = z.object({
  address: z.string().min(3).max(300),
});

export function createIntegrationsRouter(db: DbPool): Router {
  const router = Router();

  router.post(
    '/esign/envelope',
    authenticate,
    requireRole('OWNER', 'ADMIN'),
    validate({ body: esignEnvelopeSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof esignEnvelopeSchema>;
        const envelope = await createSandboxEnvelope(body);
        await markLeasePendingSignature(db, {
          leaseId: body.leaseId,
          actorId: req.user!.id,
          isAdmin: req.user!.role === 'ADMIN',
          envelopeId: envelope.envelopeId,
          requestId: req.requestId,
        });
        res.status(201).json({ data: envelope });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/payments/intent',
    authenticate,
    requireRole('ACTIVE_TENANT', 'OWNER', 'ADMIN'),
    validate({ body: paymentIntentSchema }),
    async (req, res, next) => {
      try {
        const body = req.body as z.infer<typeof paymentIntentSchema>;
        const result = await createSandboxPaymentIntent(db, {
          leaseId: body.leaseId,
          payerId: req.user!.id,
          amount: body.amount,
          currency: body.currency,
          idempotencyKey: body.idempotencyKey,
        });
        res.status(result.idempotentReplay ? 200 : 201).json({ data: result });
      } catch (error) {
        next(error);
      }
    },
  );

  router.post(
    '/maps/geocode',
    authenticate,
    validate({ body: geocodeSchema }),
    async (req, res, next) => {
      try {
        const { address } = req.body as z.infer<typeof geocodeSchema>;
        const result = await geocodeSandbox(address);
        res.status(200).json({ data: result });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
