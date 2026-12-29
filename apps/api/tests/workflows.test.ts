import type { AuthUser } from '@propertysphere/shared';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { env } from '../src/config/env.js';
import { generateMonthlySchedules, renewLease } from '../src/services/lifecycle.js';
import { createMockDb } from './helpers/mockDb.js';

const OWNER_A = '10000000-0000-4000-8000-000000000001';
const OWNER_B = '10000000-0000-4000-8000-000000000002';
const TENANT_A = '10000000-0000-4000-8000-000000000005';
const FM_USER = '10000000-0000-4000-8000-000000000008';

const UNIT_1 = '30000000-0000-4000-8000-000000000001';
const LEASE_1 = '60000000-0000-4000-8000-000000000001';
const LEASE_2 = '60000000-0000-4000-8000-000000000002';
const DOC_1 = '80000000-0000-4000-8000-000000000001';
const TICKET_1 = '70000000-0000-4000-8000-000000000001';

function tokenFor(user: AuthUser): string {
  return jwt.sign({ ...user, type: 'access' }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });
}

describe('Phase 7: Workflow Regression Tests', () => {
  it('generates exact monthly rent schedules for a 12-month lease', () => {
    const slices = generateMonthlySchedules('2026-01-01', '2027-01-01', 38000);
    expect(slices).toHaveLength(12);
    expect(slices[0]).toEqual({
      periodStart: '2026-01-01',
      periodEnd: '2026-02-01',
      dueDate: '2026-01-05',
      amountDue: 38000,
    });
    expect(slices[11]!.periodEnd).toBe('2027-01-01');
  });

  it('supports non-overlapping lease renewal continuity and rejects invalid renewal dates', async () => {
    let insertedRenewed = false;
    const db = createMockDb((sql) => {
      if (sql.includes('SELECT * FROM leases WHERE id =')) {
        return {
          rows: [
            {
              id: LEASE_1,
              unit_id: UNIT_1,
              tenant_id: TENANT_A,
              owner_id: OWNER_A,
              deposit_amount: '150000.00',
              status: 'ACTIVE',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FOR UPDATE')) {
        return { rows: [{ id: UNIT_1 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO leases')) {
        insertedRenewed = true;
        return { rows: [{ id: LEASE_2, status: 'RENEWED' }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    await expect(
      renewLease(db, {
        leaseId: LEASE_1,
        actorId: OWNER_A,
        isAdmin: false,
        newStartDate: '2027-01-01',
        newEndDate: '2026-12-01',
        monthlyRent: 40000,
      }),
    ).rejects.toThrow('newEndDate must be after newStartDate');

    const renewed = await renewLease(db, {
      leaseId: LEASE_1,
      actorId: OWNER_A,
      isAdmin: false,
      newStartDate: '2027-01-01',
      newEndDate: '2028-01-01',
      monthlyRent: 40000,
    });
    expect(insertedRenewed).toBe(true);
    expect(renewed).toEqual({ id: LEASE_2, status: 'RENEWED' });
  });

  it('rejects overlapping active lease (23P01 -> 409) and duplicate active application (23505 -> 409)', async () => {
    const db = createMockDb((sql) => {
      if (sql.includes('SELECT * FROM leases WHERE id =')) {
        return {
          rows: [
            {
              id: LEASE_1,
              unit_id: UNIT_1,
              owner_id: OWNER_A,
              start_date: '2026-01-01',
              end_date: '2027-01-01',
              monthly_rent: '38000.00',
              deposit_amount: '150000.00',
              status: 'PENDING_SIGNATURE',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FOR UPDATE')) {
        return { rows: [{ id: UNIT_1, status: 'AVAILABLE' }], rowCount: 1 };
      }
      if (sql.includes("SET status = 'ACTIVE'")) {
        const err = new Error('exclusion constraint violation') as Error & { code: string };
        err.code = '23P01';
        throw err;
      }
      if (sql.includes('SELECT id FROM units')) {
        return { rows: [{ id: UNIT_1 }], rowCount: 1 };
      }
      if (sql.includes('INSERT INTO applications')) {
        const err = new Error('uq_active_application') as Error & { code: string };
        err.code = '23505';
        throw err;
      }
      return { rows: [], rowCount: 0 };
    });

    const app = createApp(db);
    const ownerToken = tokenFor({
      id: OWNER_A,
      email: 'owner1@propertysphere.example',
      fullName: 'Owner A',
      role: 'OWNER',
    });
    const tenantToken = tokenFor({
      id: TENANT_A,
      email: 'tenant1@propertysphere.example',
      fullName: 'Tenant A',
      role: 'PROSPECTIVE_TENANT',
    });

    const leaseRes = await request(app)
      .post(`/api/v1/lifecycle/leases/${LEASE_1}/activate`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ signatureEnvelopeId: 'sbx_env_overlap' });
    expect(leaseRes.status).toBe(409);

    const appRes = await request(app)
      .post('/api/v1/applications')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ unitId: UNIT_1, monthlyIncome: 120000, moveInDate: '2027-02-01' });
    expect(appRes.status).toBe(409);
  });

  it('enforces cross-owner document 403 and valid maintenance transitions', async () => {
    let ticketStatus = 'OPEN';
    const db = createMockDb((sql, params) => {
      if (sql.includes('FROM documents d')) {
        return {
          rows: [
            {
              id: DOC_1,
              owner_id: OWNER_A,
              unit_id: UNIT_1,
              lease_id: LEASE_1,
              maintenance_id: null,
              storage_key: 'leases/doc.pdf',
              file_name: 'agreement.pdf',
              mime_type: 'application/pdf',
              size_bytes: 1024,
              visibility_scope: 'LEASE_PARTIES',
              created_at: new Date().toISOString(),
              lease_tenant_id: TENANT_A,
              lease_owner_id: OWNER_A,
              maintenance_assigned_to: null,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM maintenance_requests mr')) {
        return {
          rows: [
            {
              id: TICKET_1,
              status: ticketStatus,
              assigned_to: FM_USER,
              owner_id: OWNER_A,
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE maintenance_requests')) {
        ticketStatus = params[0] as string;
        return { rows: [{ id: TICKET_1, status: ticketStatus }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    });

    const app = createApp(db);
    const ownerBToken = tokenFor({
      id: OWNER_B,
      email: 'owner2@propertysphere.example',
      fullName: 'Owner B',
      role: 'OWNER',
    });
    const ownerAToken = tokenFor({
      id: OWNER_A,
      email: 'owner1@propertysphere.example',
      fullName: 'Owner A',
      role: 'OWNER',
    });

    const docRes = await request(app)
      .get(`/api/v1/documents/${DOC_1}/download`)
      .set('Authorization', `Bearer ${ownerBToken}`);
    expect(docRes.status).toBe(403);

    const assignRes = await request(app)
      .patch(`/api/v1/lifecycle/maintenance/${TICKET_1}/transition`)
      .set('Authorization', `Bearer ${ownerAToken}`)
      .send({ status: 'ASSIGNED', assignedTo: FM_USER });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.status).toBe('ASSIGNED');
  });

  it('enforces ADMIN-only /audit-logs, deposit settlement bounds, and /metrics exposition', async () => {
    const DEPOSIT_1 = '63000000-0000-4000-8000-000000000001';
    const ADMIN_ID = '10000000-0000-4000-8000-000000000009';

    const db = createMockDb((sql) => {
      if (sql.includes('FROM audit_logs al')) {
        if (sql.includes('COUNT(*)')) {
          return { rows: [{ count: '1' }], rowCount: 1 };
        }
        return {
          rows: [{ id: 1, action: 'LEASE_ACTIVATED', entity_type: 'LEASE', entity_id: LEASE_1 }],
          rowCount: 1,
        };
      }
      if (sql.includes('FROM deposits d')) {
        return {
          rows: [
            {
              id: DEPOSIT_1,
              lease_id: LEASE_1,
              owner_id: OWNER_A,
              amount_held: '150000.00',
              status: 'HELD',
            },
          ],
          rowCount: 1,
        };
      }
      if (sql.includes('UPDATE deposits')) {
        return {
          rows: [
            {
              id: DEPOSIT_1,
              deductions: '12000.00',
              refunded_amount: '138000.00',
              amount_held: '0.00',
              status: 'PARTIALLY_REFUNDED',
            },
          ],
          rowCount: 1,
        };
      }
      return { rows: [], rowCount: 0 };
    });

    const app = createApp(db);
    const ownerToken = tokenFor({
      id: OWNER_A,
      email: 'owner1@propertysphere.example',
      fullName: 'Owner A',
      role: 'OWNER',
    });
    const adminToken = tokenFor({
      id: ADMIN_ID,
      email: 'admin@propertysphere.example',
      fullName: 'Admin',
      role: 'ADMIN',
    });

    const deniedAudit = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(deniedAudit.status).toBe(403);

    const adminAudit = await request(app)
      .get('/api/v1/audit-logs')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminAudit.status).toBe(200);
    expect(adminAudit.body.data).toHaveLength(1);

    const overDeduct = await request(app)
      .post(`/api/v1/deposits/${DEPOSIT_1}/settle`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ deductions: 200000 });
    expect(overDeduct.status).toBe(400);

    const settled = await request(app)
      .post(`/api/v1/deposits/${DEPOSIT_1}/settle`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ deductions: 12000, reason: 'Painting touch-up' });
    expect(settled.status).toBe(200);
    expect(settled.body.data.status).toBe('PARTIALLY_REFUNDED');

    const metricsRes = await request(app).get('/metrics');
    expect(metricsRes.status).toBe(200);
    expect(metricsRes.text).toContain('propertysphere_api_up 1');
  });
});
