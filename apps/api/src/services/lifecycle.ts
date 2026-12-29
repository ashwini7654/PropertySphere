import type {
  ApplicationStatus,
  LeaseStatus,
  MaintenanceStatus,
} from '@propertysphere/shared';
import { withTransaction, type DbPool } from '../db/pool.js';
import { recordAuditLog } from '../utils/audit.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';

export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  SUBMITTED: ['UNDER_REVIEW', 'WITHDRAWN'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'WITHDRAWN'],
  APPROVED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export const LEASE_TRANSITIONS: Record<LeaseStatus, readonly LeaseStatus[]> = {
  DRAFT: ['PENDING_SIGNATURE', 'TERMINATED'],
  PENDING_SIGNATURE: ['ACTIVE', 'TERMINATED'],
  ACTIVE: ['RENEWED', 'EXPIRED', 'TERMINATED'],
  RENEWED: ['ACTIVE', 'EXPIRED', 'TERMINATED'],
  EXPIRED: [],
  TERMINATED: [],
};

export const MAINTENANCE_TRANSITIONS: Record<MaintenanceStatus, readonly MaintenanceStatus[]> = {
  OPEN: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['RESOLVED', 'CANCELLED'],
  RESOLVED: ['CLOSED'],
  CLOSED: [],
  CANCELLED: [],
};

export function assertValidTransition<T extends string>(
  transitions: Record<T, readonly T[]>,
  from: T,
  to: T,
  entityName: string,
): void {
  const allowed = transitions[from] ?? [];
  if (!allowed.includes(to)) {
    throw badRequest(`Illegal ${entityName} transition from ${from} to ${to}`);
  }
}

export interface MonthlyScheduleSlice {
  periodStart: string;
  periodEnd: string;
  dueDate: string;
  amountDue: number;
}

export function generateMonthlySchedules(
  startDate: string,
  endDate: string,
  monthlyRent: number,
): MonthlyScheduleSlice[] {
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw badRequest('Invalid lease date range for rent schedule generation');
  }

  const slices: MonthlyScheduleSlice[] = [];
  let cursor = new Date(start);
  let guard = 0;

  while (cursor < end && guard < 36) {
    const nextMonth = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, cursor.getUTCDate()),
    );
    const periodEnd = nextMonth < end ? nextMonth : end;
    const due = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 5));
    if (due < cursor) {
      due.setUTCDate(cursor.getUTCDate());
    }

    slices.push({
      periodStart: cursor.toISOString().slice(0, 10),
      periodEnd: periodEnd.toISOString().slice(0, 10),
      dueDate: due.toISOString().slice(0, 10),
      amountDue: monthlyRent,
    });

    cursor = periodEnd;
    guard += 1;
  }

  return slices;
}

export async function transitionApplication(
  db: DbPool,
  input: {
    applicationId: string;
    nextStatus: ApplicationStatus;
    actorId: string;
    isAdmin: boolean;
    decisionNotes?: string;
    requestId?: string;
  },
) {
  return withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      status: ApplicationStatus;
      applicant_id: string;
      owner_id: string;
    }>(
      `SELECT a.id, a.status, a.applicant_id, p.owner_id
       FROM applications a
       JOIN units u ON u.id = a.unit_id
       JOIN properties p ON p.id = u.property_id
       WHERE a.id = $1
       LIMIT 1`,
      [input.applicationId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw notFound('Application not found');
    }

    if (input.nextStatus === 'WITHDRAWN') {
      if (existing.applicant_id !== input.actorId && !input.isAdmin) {
        throw forbidden('Only the applicant can withdraw this application');
      }
    } else if (!input.isAdmin && existing.owner_id !== input.actorId) {
      throw forbidden('Only the property owner can review this application');
    }

    assertValidTransition(APPLICATION_TRANSITIONS, existing.status, input.nextStatus, 'application');

    const updated = await client.query(
      `UPDATE applications
       SET status = $1, reviewed_by = $2, decision_notes = COALESCE($3, decision_notes), updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [input.nextStatus, input.actorId, input.decisionNotes ?? null, input.applicationId],
    );

    await recordAuditLog(client, {
      actorId: input.actorId,
      action: `APPLICATION_${input.nextStatus}`,
      entityType: 'APPLICATION',
      entityId: input.applicationId,
      oldValues: { status: existing.status },
      newValues: { status: input.nextStatus },
      requestId: input.requestId,
    });

    return updated.rows[0];
  }, db);
}

export async function markLeasePendingSignature(
  db: DbPool,
  input: {
    leaseId: string;
    actorId: string;
    isAdmin: boolean;
    envelopeId: string;
    requestId?: string;
  },
) {
  return withTransaction(async (client) => {
    const leaseRes = await client.query<{
      id: string;
      status: LeaseStatus;
      owner_id: string;
      application_id: string | null;
    }>('SELECT id, status, owner_id, application_id FROM leases WHERE id = $1 LIMIT 1', [
      input.leaseId,
    ]);
    const lease = leaseRes.rows[0];
    if (!lease) {
      throw notFound('Lease not found');
    }
    if (!input.isAdmin && lease.owner_id !== input.actorId) {
      throw forbidden('Only the property owner can send this lease for signature');
    }

    assertValidTransition(LEASE_TRANSITIONS, lease.status, 'PENDING_SIGNATURE', 'lease');

    if (lease.application_id) {
      const appRes = await client.query<{ status: ApplicationStatus }>(
        'SELECT status FROM applications WHERE id = $1 LIMIT 1',
        [lease.application_id],
      );
      if (appRes.rows[0]?.status !== 'APPROVED') {
        throw badRequest('Linked application must be APPROVED before requesting lease signature');
      }
    }

    const updated = await client.query(
      `UPDATE leases SET status = 'PENDING_SIGNATURE', updated_at = NOW() WHERE id = $1 RETURNING *`,
      [input.leaseId],
    );

    await recordAuditLog(client, {
      actorId: input.actorId,
      action: 'LEASE_SENT_FOR_SIGNATURE',
      entityType: 'LEASE',
      entityId: input.leaseId,
      oldValues: { status: lease.status },
      newValues: { status: 'PENDING_SIGNATURE', envelopeId: input.envelopeId },
      requestId: input.requestId,
    });

    return updated.rows[0];
  }, db);
}

export async function activateSignedLease(
  db: DbPool,
  input: {
    leaseId: string;
    actorId: string;
    isAdmin: boolean;
    signatureEnvelopeId: string;
    requestId?: string;
  },
) {
  if (!input.signatureEnvelopeId || input.signatureEnvelopeId.trim().length < 4) {
    throw badRequest('A recorded sandbox signature reference is required to activate a lease');
  }

  return withTransaction(async (client) => {
    const leaseRes = await client.query<{
      id: string;
      unit_id: string;
      owner_id: string;
      application_id: string | null;
      start_date: string;
      end_date: string;
      monthly_rent: string;
      deposit_amount: string;
      status: LeaseStatus;
    }>('SELECT * FROM leases WHERE id = $1 LIMIT 1', [input.leaseId]);
    const lease = leaseRes.rows[0];
    if (!lease) {
      throw notFound('Lease not found');
    }
    if (!input.isAdmin && lease.owner_id !== input.actorId) {
      throw forbidden('You do not own this lease');
    }

    assertValidTransition(LEASE_TRANSITIONS, lease.status, 'ACTIVE', 'lease');

    if (lease.application_id) {
      const appRes = await client.query<{ status: ApplicationStatus }>(
        'SELECT status FROM applications WHERE id = $1 LIMIT 1',
        [lease.application_id],
      );
      if (appRes.rows[0]?.status !== 'APPROVED') {
        throw badRequest('Linked application must be APPROVED before lease activation');
      }
    }

    await client.query('SELECT id, status FROM units WHERE id = $1 FOR UPDATE', [lease.unit_id]);

    const updatedLeaseRes = await client.query(
      `UPDATE leases
       SET status = 'ACTIVE', signed_at = COALESCE(signed_at, NOW()), activated_at = NOW(), updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [input.leaseId],
    );

    const schedules = generateMonthlySchedules(
      String(lease.start_date).slice(0, 10),
      String(lease.end_date).slice(0, 10),
      Number(lease.monthly_rent),
    );
    for (const slice of schedules) {
      await client.query(
        `INSERT INTO rent_schedules (lease_id, period_start, period_end, due_date, amount_due, status)
         VALUES ($1, $2, $3, $4, $5, 'DUE')
         ON CONFLICT (lease_id, period_start) DO NOTHING`,
        [input.leaseId, slice.periodStart, slice.periodEnd, slice.dueDate, slice.amountDue],
      );
    }

    await client.query(
      `INSERT INTO deposits (lease_id, amount_required, amount_held, status)
       VALUES ($1, $2, 0, 'HELD')
       ON CONFLICT (lease_id) DO NOTHING`,
      [input.leaseId, Number(lease.deposit_amount)],
    );

    await client.query(`UPDATE units SET status = 'OCCUPIED', updated_at = NOW() WHERE id = $1`, [
      lease.unit_id,
    ]);

    await recordAuditLog(client, {
      actorId: input.actorId,
      action: 'LEASE_ACTIVATED',
      entityType: 'LEASE',
      entityId: input.leaseId,
      oldValues: { status: lease.status },
      newValues: {
        status: 'ACTIVE',
        signatureEnvelopeId: input.signatureEnvelopeId,
        schedulesGenerated: schedules.length,
      },
      requestId: input.requestId,
    });

    return {
      lease: updatedLeaseRes.rows[0],
      schedulesGenerated: schedules.length,
    };
  }, db);
}

export async function renewLease(
  db: DbPool,
  input: {
    leaseId: string;
    actorId: string;
    isAdmin: boolean;
    newStartDate: string;
    newEndDate: string;
    monthlyRent: number;
    requestId?: string;
  },
) {
  if (input.newEndDate <= input.newStartDate) {
    throw badRequest('newEndDate must be after newStartDate');
  }

  return withTransaction(async (client) => {
    const currentRes = await client.query<{
      id: string;
      unit_id: string;
      tenant_id: string;
      owner_id: string;
      deposit_amount: string;
      status: LeaseStatus;
    }>('SELECT * FROM leases WHERE id = $1 LIMIT 1', [input.leaseId]);
    const current = currentRes.rows[0];
    if (!current) {
      throw notFound('Lease not found');
    }
    if (!input.isAdmin && current.owner_id !== input.actorId) {
      throw forbidden('You do not own this lease');
    }

    assertValidTransition(LEASE_TRANSITIONS, current.status, 'RENEWED', 'lease');

    await client.query('SELECT id FROM units WHERE id = $1 FOR UPDATE', [current.unit_id]);

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO leases (
         unit_id, tenant_id, owner_id, start_date, end_date,
         monthly_rent, deposit_amount, status, signed_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'RENEWED', NOW())
       RETURNING *`,
      [
        current.unit_id,
        current.tenant_id,
        current.owner_id,
        input.newStartDate,
        input.newEndDate,
        input.monthlyRent,
        Number(current.deposit_amount),
      ],
    );
    const renewed = inserted.rows[0]!;

    const schedules = generateMonthlySchedules(
      input.newStartDate,
      input.newEndDate,
      input.monthlyRent,
    );
    for (const slice of schedules) {
      await client.query(
        `INSERT INTO rent_schedules (lease_id, period_start, period_end, due_date, amount_due, status)
         VALUES ($1, $2, $3, $4, $5, 'DUE')
         ON CONFLICT (lease_id, period_start) DO NOTHING`,
        [renewed.id, slice.periodStart, slice.periodEnd, slice.dueDate, slice.amountDue],
      );
    }

    await recordAuditLog(client, {
      actorId: input.actorId,
      action: 'LEASE_RENEWED',
      entityType: 'LEASE',
      entityId: renewed.id,
      oldValues: { previousLeaseId: current.id },
      newValues: { startDate: input.newStartDate, endDate: input.newEndDate },
      requestId: input.requestId,
    });

    return renewed;
  }, db);
}

export async function flagOverdueRentSchedules(
  db: DbPool,
  asOfDate: string = new Date().toISOString().slice(0, 10),
) {
  const result = await db.query<{
    id: string;
    lease_id: string;
    due_date: string;
    amount_due: string;
    amount_paid: string;
  }>(
    `UPDATE rent_schedules
     SET status = 'OVERDUE'
     WHERE status IN ('DUE', 'PARTIAL')
       AND due_date < $1
     RETURNING id, lease_id, due_date, amount_due, amount_paid`,
    [asOfDate],
  );
  return {
    asOfDate,
    flaggedCount: result.rows.length,
    flaggedIds: result.rows.map((r) => r.id),
  };
}

export async function transitionMaintenanceTicket(
  db: DbPool,
  input: {
    ticketId: string;
    nextStatus: MaintenanceStatus;
    actorId: string;
    actorRole: string;
    assignedTo?: string;
    actualCost?: number;
    requestId?: string;
  },
) {
  return withTransaction(async (client) => {
    const existingRes = await client.query<{
      id: string;
      status: MaintenanceStatus;
      assigned_to: string | null;
      owner_id: string;
    }>(
      `SELECT mr.id, mr.status, mr.assigned_to, p.owner_id
       FROM maintenance_requests mr
       JOIN units u ON u.id = mr.unit_id
       JOIN properties p ON p.id = u.property_id
       WHERE mr.id = $1
       LIMIT 1`,
      [input.ticketId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw notFound('Maintenance request not found');
    }

    const isOwner = input.actorRole === 'OWNER' && existing.owner_id === input.actorId;
    const isFm =
      input.actorRole === 'FACILITY_MANAGER' && existing.assigned_to === input.actorId;
    if (input.actorRole !== 'ADMIN' && !isOwner && !isFm) {
      throw forbidden('You are not authorized to transition this maintenance ticket');
    }

    assertValidTransition(MAINTENANCE_TRANSITIONS, existing.status, input.nextStatus, 'maintenance');

    if (input.nextStatus === 'ASSIGNED' && !input.assignedTo && !existing.assigned_to) {
      throw badRequest('assignedTo is required when assigning a maintenance request');
    }

    const updated = await client.query(
      `UPDATE maintenance_requests
       SET status = $1,
           assigned_to = COALESCE($2, assigned_to),
           actual_cost = COALESCE($3, actual_cost),
           resolved_at = CASE WHEN $1 = 'RESOLVED' THEN NOW() ELSE resolved_at END,
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [input.nextStatus, input.assignedTo ?? null, input.actualCost ?? null, input.ticketId],
    );

    await recordAuditLog(client, {
      actorId: input.actorId,
      action: `MAINTENANCE_${input.nextStatus}`,
      entityType: 'MAINTENANCE_REQUEST',
      entityId: input.ticketId,
      oldValues: { status: existing.status },
      newValues: { status: input.nextStatus, assignedTo: input.assignedTo ?? existing.assigned_to },
      requestId: input.requestId,
    });

    return updated.rows[0];
  }, db);
}
