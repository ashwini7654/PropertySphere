import type { AuthUser } from '@propertysphere/shared';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { createMockDb } from './helpers/mockDb.js';

const OWNER_A_ID = '10000000-0000-4000-8000-000000000001';
const OWNER_B_ID = '10000000-0000-4000-8000-000000000002';
const TENANT_A_ID = '10000000-0000-4000-8000-000000000005';
const TENANT_B_ID = '10000000-0000-4000-8000-000000000006';
const FM_ID = '10000000-0000-4000-8000-000000000008';

const PROPERTY_A_ID = '20000000-0000-4000-8000-000000000001';
const UNIT_1_ID = '30000000-0000-4000-8000-000000000001';
const LEASE_A_ID = '60000000-0000-4000-8000-000000000001';
const DOC_A_ID = '80000000-0000-4000-8000-000000000001';

function makeToken(user: AuthUser): string {
  return jwt.sign({ ...user, type: 'access' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

describe('PropertySphere API', () => {
  describe('Health & Error Handling', () => {
    it('GET /health returns 200 ok', async () => {
      const db = createMockDb(() => ({ rows: [], rowCount: 0 }));
      const app = createApp(db);

      const res = await request(app).get('/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('propertysphere-api');
      expect(res.headers['x-request-id']).toBeDefined();
    });

    it('does not leak stack traces on internal errors', async () => {
      const db = createMockDb(() => {
        throw new Error('sensitive db connection string leak');
      });
      const app = createApp(db);

      const res = await request(app).get('/api/v1/properties');
      expect(res.status).toBe(500);
      expect(res.body.error.code).toBe('INTERNAL_ERROR');
      expect(res.body.error.message).toBe('An unexpected error occurred');
      expect(JSON.stringify(res.body)).not.toContain('sensitive db');
      expect(res.body.error.stack).toBeUndefined();
    });
  });

  describe('Authentication', () => {
    it('rejects invalid signup payload with 400 VALIDATION_ERROR', async () => {
      const db = createMockDb(() => ({ rows: [], rowCount: 0 }));
      const app = createApp(db);

      const res = await request(app).post('/api/v1/auth/signup').send({
        email: 'not-an-email',
        password: 'short',
        fullName: 'A',
      });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(res.body.error.stack).toBeUndefined();
    });

    it('rejects invalid login credentials with 401', async () => {
      const hash = await bcrypt.hash('CorrectPassword123!', 10);
      const db = createMockDb((sql) => {
        if (sql.includes('FROM users')) {
          return {
            rows: [
              {
                id: OWNER_A_ID,
                email: 'owner1@propertysphere.example',
                password_hash: hash,
                full_name: 'Owner One',
                phone: null,
                role: 'OWNER',
                is_active: true,
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'owner1@propertysphere.example',
        password: 'WrongPassword!',
      });

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('rejects GET /api/v1/auth/me without token with 401', async () => {
      const db = createMockDb(() => ({ rows: [], rowCount: 0 }));
      const app = createApp(db);

      const res = await request(app).get('/api/v1/auth/me');
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });
  });

  describe('RBAC & Resource-Level Authorization', () => {
    it('returns 403 when Owner B tries to edit Owner A property', async () => {
      const db = createMockDb((sql) => {
        if (sql.includes('FROM properties WHERE id =')) {
          return {
            rows: [{ id: PROPERTY_A_ID, owner_id: OWNER_A_ID, name: 'Emerald Heights' }],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);
      const ownerBToken = makeToken({
        id: OWNER_B_ID,
        email: 'owner2@propertysphere.example',
        fullName: 'Owner Two',
        role: 'OWNER',
      });

      const res = await request(app)
        .patch(`/api/v1/properties/${PROPERTY_A_ID}`)
        .set('Authorization', `Bearer ${ownerBToken}`)
        .send({ name: 'Hijacked Property' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 403 when Tenant B tries to read Tenant A lease', async () => {
      const db = createMockDb((sql) => {
        if (sql.includes('FROM leases l')) {
          return {
            rows: [
              {
                id: LEASE_A_ID,
                owner_id: OWNER_A_ID,
                tenant_id: TENANT_A_ID,
                monthly_rent: '38000.00',
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);
      const tenantBToken = makeToken({
        id: TENANT_B_ID,
        email: 'tenant2@propertysphere.example',
        fullName: 'Tenant Two',
        role: 'ACTIVE_TENANT',
      });

      const res = await request(app)
        .get(`/api/v1/leases/${LEASE_A_ID}`)
        .set('Authorization', `Bearer ${tenantBToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 403 when Tenant B tries to access Tenant A document', async () => {
      const db = createMockDb((sql) => {
        if (sql.includes('FROM documents d')) {
          return {
            rows: [
              {
                id: DOC_A_ID,
                owner_id: OWNER_A_ID,
                unit_id: UNIT_1_ID,
                lease_id: LEASE_A_ID,
                maintenance_id: null,
                storage_key: 'leases/doc.pdf',
                file_name: 'signed-agreement.pdf',
                mime_type: 'application/pdf',
                size_bytes: 1024,
                visibility_scope: 'LEASE_PARTIES',
                created_at: new Date().toISOString(),
                lease_tenant_id: TENANT_A_ID,
                lease_owner_id: OWNER_A_ID,
                maintenance_assigned_to: null,
              },
            ],
            rowCount: 1,
          };
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);
      const tenantBToken = makeToken({
        id: TENANT_B_ID,
        email: 'tenant2@propertysphere.example',
        fullName: 'Tenant Two',
        role: 'ACTIVE_TENANT',
      });

      const res = await request(app)
        .get(`/api/v1/documents/${DOC_A_ID}`)
        .set('Authorization', `Bearer ${tenantBToken}`);

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    });

    it('returns 403 when Facility Manager tries to access private lease/payment/rent-schedule data', async () => {
      const db = createMockDb(() => ({ rows: [], rowCount: 0 }));
      const app = createApp(db);
      const fmToken = makeToken({
        id: FM_ID,
        email: 'facility1@propertysphere.example',
        fullName: 'Facility Manager',
        role: 'FACILITY_MANAGER',
      });

      const leaseRes = await request(app)
        .get('/api/v1/leases')
        .set('Authorization', `Bearer ${fmToken}`);
      const paymentRes = await request(app)
        .get('/api/v1/payments')
        .set('Authorization', `Bearer ${fmToken}`);
      const rentRes = await request(app)
        .get('/api/v1/rent-schedules')
        .set('Authorization', `Bearer ${fmToken}`);

      expect(leaseRes.status).toBe(403);
      expect(paymentRes.status).toBe(403);
      expect(rentRes.status).toBe(403);
    });
  });

  describe('Domain Conflict & Idempotency Mapping', () => {
    it('maps duplicate active application (23505) to 409 CONFLICT', async () => {
      const db = createMockDb((sql) => {
        if (sql.includes('SELECT id FROM units')) {
          return { rows: [{ id: UNIT_1_ID }], rowCount: 1 };
        }
        if (sql.includes('INSERT INTO applications')) {
          const err = new Error('duplicate key value violates unique constraint') as Error & {
            code: string;
          };
          err.code = '23505';
          throw err;
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);
      const tenantToken = makeToken({
        id: TENANT_A_ID,
        email: 'tenant1@propertysphere.example',
        fullName: 'Tenant One',
        role: 'PROSPECTIVE_TENANT',
      });

      const res = await request(app)
        .post('/api/v1/applications')
        .set('Authorization', `Bearer ${tenantToken}`)
        .send({
          unitId: UNIT_1_ID,
          monthlyIncome: 120000,
          moveInDate: '2027-02-01',
        });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
    });

    it('maps overlapping active lease (23P01) to 409 CONFLICT', async () => {
      const db = createMockDb((sql) => {
        if (sql.includes('SELECT * FROM leases WHERE id =')) {
          return {
            rows: [
              {
                id: LEASE_A_ID,
                unit_id: UNIT_1_ID,
                owner_id: OWNER_A_ID,
                status: 'DRAFT',
              },
            ],
            rowCount: 1,
          };
        }
        if (sql.includes('FOR UPDATE')) {
          return { rows: [{ id: UNIT_1_ID, status: 'AVAILABLE' }], rowCount: 1 };
        }
        if (sql.includes('UPDATE leases')) {
          const err = new Error('conflicting key value violates exclusion constraint') as Error & {
            code: string;
          };
          err.code = '23P01';
          throw err;
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);
      const ownerToken = makeToken({
        id: OWNER_A_ID,
        email: 'owner1@propertysphere.example',
        fullName: 'Owner One',
        role: 'OWNER',
      });

      const res = await request(app)
        .post(`/api/v1/leases/${LEASE_A_ID}/activate`)
        .set('Authorization', `Bearer ${ownerToken}`);

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CONFLICT');
    });

    it('returns existing payment on duplicate idempotencyKey without double-charging', async () => {
      const existingPayment = {
        id: '64000000-0000-4000-8000-000000000099',
        lease_id: LEASE_A_ID,
        payer_id: TENANT_A_ID,
        amount: '38000.00',
        currency: 'INR',
        idempotency_key: 'idem-key-12345678',
        status: 'SUCCEEDED',
      };
      const db = createMockDb((sql) => {
        if (sql.includes('FROM payments WHERE idempotency_key =')) {
          return { rows: [existingPayment], rowCount: 1 };
        }
        return { rows: [], rowCount: 0 };
      });
      const app = createApp(db);
      const tenantToken = makeToken({
        id: TENANT_A_ID,
        email: 'tenant1@propertysphere.example',
        fullName: 'Tenant One',
        role: 'ACTIVE_TENANT',
      });

      const res = await request(app)
        .post('/api/v1/payments')
        .set('Authorization', `Bearer ${tenantToken}`)
        .send({
          leaseId: LEASE_A_ID,
          amount: 38000,
          currency: 'INR',
          idempotencyKey: 'idem-key-12345678',
        });

      expect(res.status).toBe(200);
      expect(res.body.idempotentReplay).toBe(true);
      expect(res.body.data.id).toBe(existingPayment.id);
    });
  });
});
