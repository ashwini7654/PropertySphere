import type { AuthUser } from '@propertysphere/shared';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { computeWebhookSignature } from '../src/routes/webhooks.js';
import { flagOverdueRentSchedules } from '../src/services/lifecycle.js';
import { runWorkerTick } from '../src/worker.js';
import { createMockDb } from './helpers/mockDb.js';

const OWNER_ID = '10000000-0000-4000-8000-000000000001';
const UNIT_ID = '30000000-0000-4000-8000-000000000001';
const APP_ID = '52000000-0000-4000-8000-000000000001';
const LEASE_ID = '60000000-0000-4000-8000-000000000001';
const TICKET_ID = '70000000-0000-4000-8000-000000000001';

function ownerToken(): string {
  const user: AuthUser = {
    id: OWNER_ID,
    email: 'owner1@propertysphere.example',
    fullName: 'Owner One',
    role: 'OWNER',
  };
  return jwt.sign({ ...user, type: 'access' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

describe('Phase 5: Rental Lifecycle, Worker & Sandbox Integrations', () => {
  it('completes happy path: APPROVED application -> DRAFT lease -> sandbox e-sign -> ACTIVE lease with schedules & deposit', async () => {
    let leaseStatus = 'DRAFT';
    let rentScheduleInserts = 0;
    let depositInserted = false;

    const db = createMockDb((sql) => {
      if (sql.includes('SELECT id, status, owner_id, application_id FROM leases')) {
        return {
          rows: [
            {
              id: LEASE_ID,
              status: leaseStatus,
              owner_id: OWNER_ID,
              application_id: APP_ID,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT status FROM applications')) {
        return { rows: [{ status: 'APPROVED' }], rowCount: 1 };
      }
      if (sql.includes("UPDATE leases SET status = 'PENDING_SIGNATURE'")) {
        leaseStatus = 'PENDING_SIGNATURE';
        return { rows: [{ id: LEASE_ID, status: leaseStatus }], rowCount: 1 };
      }
      if (sql.includes('SELECT * FROM leases WHERE id =')) {
        return {
          rows: [
            {
              id: LEASE_ID,
              unit_id: UNIT_ID,
              owner_id: OWNER_ID,
              application_id: APP_ID,
              start_date: '2027-01-01',
              end_date: '2027-04-01',
              monthly_rent: '38000.00',
              deposit_amount: '150000.00',
              status: leaseStatus,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FOR UPDATE')) {
        return { rows: [{ id: UNIT_ID, status: 'AVAILABLE' }], rowCount: 1 };
      }
      if (sql.includes("SET status = 'ACTIVE'")) {
        leaseStatus = 'ACTIVE';
        return { rows: [{ id: LEASE_ID, status: 'ACTIVE' }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO rent_schedules')) {
        rentScheduleInserts += 1;
        return { rows: [], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO deposits')) {
        depositInserted = true;
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const app = createApp(db);
    const token = ownerToken();

    // 1. Sandbox e-signature envelope (must explicitly be non-binding)
    const esignRes = await request(app)
      .post('/api/v1/integrations/esign/envelope')
      .set('Authorization', `Bearer ${token}`)
      .send({
        leaseId: LEASE_ID,
        signerEmail: 'tenant1@propertysphere.example',
        signerName: 'Siddharth Nair',
      });

    expect(esignRes.status).toBe(201);
    expect(esignRes.body.data.isLegallyBinding).toBe(false);
    expect(esignRes.body.data.adapterMode).toBe('sandbox');
    const envelopeId = esignRes.body.data.envelopeId as string;

    // 2. Activate lease with recorded signature envelope
    const activateRes = await request(app)
      .post(`/api/v1/lifecycle/leases/${LEASE_ID}/activate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ signatureEnvelopeId: envelopeId });

    expect(activateRes.status).toBe(200);
    expect(activateRes.body.data.status).toBe('ACTIVE');
    expect(activateRes.body.schedulesGenerated).toBe(3);
    expect(rentScheduleInserts).toBe(3);
    expect(depositInserted).toBe(true);
  });

  it('rejects illegal state transitions (missing signature, skipping UNDER_REVIEW, invalid maintenance jump)', async () => {
    const db = createMockDb((sql) => {
      if (sql.includes('FROM applications a')) {
        return {
          rows: [
            {
              id: APP_ID,
              status: 'SUBMITTED',
              applicant_id: '10000000-0000-4000-8000-000000000005',
              owner_id: OWNER_ID,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('SELECT * FROM leases WHERE id =')) {
        return {
          rows: [
            {
              id: LEASE_ID,
              unit_id: UNIT_ID,
              owner_id: OWNER_ID,
              status: 'DRAFT',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM maintenance_requests mr')) {
        return {
          rows: [
            {
              id: TICKET_ID,
              status: 'OPEN',
              assigned_to: null,
              owner_id: OWNER_ID,
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });

    const app = createApp(db);
    const token = ownerToken();

    // Skipping UNDER_REVIEW (SUBMITTED -> APPROVED)
    const appRes = await request(app)
      .patch(`/api/v1/lifecycle/applications/${APP_ID}/transition`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'APPROVED' });
    expect(appRes.status).toBe(400);

    // Activating lease without signatureEnvelopeId
    const noSigRes = await request(app)
      .post(`/api/v1/lifecycle/leases/${LEASE_ID}/activate`)
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(noSigRes.status).toBe(400);

    // Activating DRAFT lease directly (must be PENDING_SIGNATURE)
    const draftActivateRes = await request(app)
      .post(`/api/v1/lifecycle/leases/${LEASE_ID}/activate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ signatureEnvelopeId: 'sbx_env_12345' });
    expect(draftActivateRes.status).toBe(400);

    // Invalid maintenance jump (OPEN -> RESOLVED)
    const maintRes = await request(app)
      .patch(`/api/v1/lifecycle/maintenance/${TICKET_ID}/transition`)
      .set('Authorization', `Bearer ${token}`)
      .send({ status: 'RESOLVED' });
    expect(maintRes.status).toBe(400);
  });

  it('rejects invalid webhook HMAC signature with 401 and deduplicates event_id', async () => {
    const seenEvents = new Set<string>();
    const db = createMockDb((sql, params) => {
      if (sql.includes('SELECT id FROM webhooks_log WHERE event_id =')) {
        const eventId = params[0] as string;
        return {
          rows: seenEvents.has(eventId) ? [{ id: 'hook-1' }] : [],
          rowCount: seenEvents.has(eventId) ? 1 : 0,
        };
      }
      if (sql.includes('INSERT INTO webhooks_log')) {
        seenEvents.add(params[1] as string);
        return { rows: [], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const app = createApp(db);
    const payload = {
      eventId: 'evt-sandbox-001',
      eventType: 'payment.succeeded',
      payload: { amount: 38000 },
    };

    const badSigRes = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', 'invalid-signature')
      .send(payload);
    expect(badSigRes.status).toBe(401);

    const validSig = computeWebhookSignature(
      payload,
      process.env.WEBHOOK_SIGNING_SECRET || 'dev_sandbox_webhook_secret',
    );

    const firstRes = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', validSig)
      .send(payload);
    expect(firstRes.status).toBe(200);
    expect(firstRes.body.status).toBe('processed');

    const dupRes = await request(app)
      .post('/api/v1/webhooks/payments')
      .set('x-webhook-signature', validSig)
      .send(payload);
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.status).toBe('duplicate_ignored');
  });

  it('flags overdue rent idempotently in worker tick', async () => {
    const schedules = [
      { id: 'rs-1', lease_id: LEASE_ID, due_date: '2026-12-05', amount_due: '38000', amount_paid: '0', status: 'DUE' },
      { id: 'rs-2', lease_id: LEASE_ID, due_date: '2026-11-05', amount_due: '38000', amount_paid: '38000', status: 'PAID' },
    ];

    const db = createMockDb((sql, params) => {
      if (sql.includes("UPDATE rent_schedules") && sql.includes("SET status = 'OVERDUE'")) {
        const asOf = params[0] as string;
        const flagged = schedules.filter(
          (s) => (s.status === 'DUE' || s.status === 'PARTIAL') && s.due_date < asOf,
        );
        for (const item of flagged) {
          item.status = 'OVERDUE';
        }
        return { rows: flagged, rowCount: flagged.length };
      }
      return { rows: [], rowCount: 0 };
    });

    const first = await flagOverdueRentSchedules(db, '2026-12-29');
    expect(first.flaggedCount).toBe(1);
    expect(first.flaggedIds).toEqual(['rs-1']);

    const second = await runWorkerTick(db, '2026-12-29');
    expect(second.overdueFlagged).toBe(0);
  });
});
