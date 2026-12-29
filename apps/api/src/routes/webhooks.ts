import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { DbPool } from '../db/pool.js';
import { validate } from '../middleware/validate.js';
import { unauthorized } from '../utils/errors.js';

const providerParamSchema = z.object({
  provider: z.enum(['payments', 'esign', 'notifications']),
});

const webhookBodySchema = z.object({
  eventId: z.string().min(4).max(128),
  eventType: z.string().min(2).max(100),
  payload: z.record(z.unknown()).default({}),
});

export function computeWebhookSignature(payload: unknown, secret: string): string {
  return crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
}

function verifyHmacSignature(payload: unknown, signatureHeader: string | undefined, secret: string): boolean {
  if (!signatureHeader) {
    return false;
  }
  const expected = computeWebhookSignature(payload, secret);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(signatureHeader.trim(), 'utf8');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

export function createWebhooksRouter(db: DbPool): Router {
  const router = Router();
  const webhookSecret = process.env.WEBHOOK_SIGNING_SECRET || 'dev_sandbox_webhook_secret';

  router.post(
    '/:provider',
    validate({ params: providerParamSchema, body: webhookBodySchema }),
    async (req, res, next) => {
      try {
        const { provider } = req.params as z.infer<typeof providerParamSchema>;
        const body = req.body as z.infer<typeof webhookBodySchema>;
        const signature = req.header('x-webhook-signature');

        const isValid = verifyHmacSignature(req.body, signature, webhookSecret);
        if (!isValid) {
          throw unauthorized('Invalid webhook HMAC signature');
        }

        const existing = await db.query<{ id: string }>(
          'SELECT id FROM webhooks_log WHERE event_id = $1 LIMIT 1',
          [body.eventId],
        );
        if (existing.rows.length > 0) {
          res.status(200).json({
            status: 'duplicate_ignored',
            eventId: body.eventId,
            provider,
          });
          return;
        }

        await db.query(
          `INSERT INTO webhooks_log (
             provider, event_id, event_type, payload, signature_valid, status, processed_at
           ) VALUES ($1, $2, $3, $4::jsonb, TRUE, 'PROCESSED', NOW())`,
          [provider, body.eventId, body.eventType, JSON.stringify(body.payload)],
        );

        res.status(200).json({
          status: 'processed',
          eventId: body.eventId,
          provider,
        });
      } catch (error) {
        next(error);
      }
    },
  );

  return router;
}
