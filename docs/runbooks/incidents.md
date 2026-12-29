# Incident Simulation Runbooks

## 1. Incorrect Unit Availability
- **Symptom**: A unit appears `AVAILABLE` in `/api/v1/units` despite having an `ACTIVE` lease.
- **Reproduction**: Approval of an application or manual unit update without transactional lease activation.
- **Diagnostic Query**:
  ```sql
  SELECT u.id, u.unit_number, u.status AS unit_status, l.id AS lease_id, l.status AS lease_status
  FROM units u
  JOIN leases l ON l.unit_id = u.id
  WHERE l.status IN ('ACTIVE', 'RENEWED') AND u.status <> 'OCCUPIED';
  ```
- **Root Cause & Fix**: `activateSignedLease` in `apps/api/src/services/lifecycle.ts` locks the unit row (`FOR UPDATE`) and atomically sets `units.status = 'OCCUPIED'`.
- **Regression Prevention**: Application approval (`PATCH /api/v1/applications/:id/review`) never mutates unit status; unit status is updated only inside the lease activation transaction.

## 2. Duplicate Application Submission
- **Symptom**: An applicant submits multiple concurrent applications for the same unit.
- **Reproduction**: Send two `POST /api/v1/applications` requests for the same `(unitId, applicantId)` while the first is `SUBMITTED`.
- **Diagnostic Query**:
  ```sql
  SELECT unit_id, applicant_id, COUNT(*)
  FROM applications
  WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED')
  GROUP BY unit_id, applicant_id
  HAVING COUNT(*) > 1;
  ```
- **Root Cause & Fix**: Partial unique index `uq_active_application` in `003_rental_lifecycle.sql` + `23505 -> 409 CONFLICT` mapping in `errorHandler.ts`.
- **Regression Prevention**: Verified in `verify_constraints.sql` and `apps/api/tests/api.test.ts`.

## 3. Rent Payment Mismatch / Duplicate Webhook
- **Symptom**: Provider retries a webhook or client retries `POST /api/v1/payments`, risking double-crediting.
- **Reproduction**: Re-send `POST /api/v1/webhooks/payments` with the same `eventId`, or retry `POST /api/v1/payments` with the same `idempotencyKey`.
- **Diagnostic Query**:
  ```sql
  SELECT event_id, COUNT(*) FROM webhooks_log GROUP BY event_id HAVING COUNT(*) > 1;
  SELECT idempotency_key, COUNT(*) FROM payments GROUP BY idempotency_key HAVING COUNT(*) > 1;
  ```
- **Root Cause & Fix**: `webhooks.ts` verifies HMAC-SHA256 (`crypto.timingSafeEqual`) and deduplicates by `webhooks_log.event_id`; `payments.ts` deduplicates by `payments.idempotency_key`.
- **Regression Prevention**: Verified in `apps/api/tests/lifecycle.test.ts` and `api.test.ts`.

## 4. Unauthorized Document Exposure
- **Symptom**: A tenant or another owner attempts to fetch metadata or download URL for another user's lease agreement.
- **Reproduction**: `GET /api/v1/documents/:id` or `/download` as a non-party user.
- **Diagnostic Log / Query**:
  Filter API JSON logs by `path` matching `/api/v1/documents/` and `statusCode: 403` using `X-Request-Id`.
- **Root Cause & Fix**: `getAuthorizedDocument` in `apps/api/src/routes/documents.ts` checks `ADMIN`, `doc.owner_id`, `lease_tenant_id`, `lease_owner_id`, or `maintenance_assigned_to` before returning metadata or signed URL.
- **Regression Prevention**: Verified in `apps/api/tests/api.test.ts` and `workflows.test.ts`.

## 5. Failed Lease Activation Workflow Mid-Transaction
- **Symptom**: Lease activation fails mid-way (e.g., overlapping active lease triggers `23P01` or DB error during schedule generation).
- **Reproduction**: Attempt to activate a `PENDING_SIGNATURE` lease whose `[start_date, end_date)` overlaps an existing `ACTIVE` lease on the same unit.
- **Diagnostic Query**:
  ```sql
  SELECT id, unit_id, start_date, end_date, status FROM leases WHERE unit_id = '<unit_uuid>';
  ```
- **Root Cause & Fix**: `activateSignedLease` wraps unit lock (`FOR UPDATE`), lease update, `rent_schedules` inserts, `deposits` insert, and `units` update inside `withTransaction` (`BEGIN` / `ROLLBACK` on error), and `ex_no_overlapping_active_leases` (`23P01 -> 409`) prevents partial state.
- **Regression Prevention**: Verified in `verify_constraints.sql` and `apps/api/tests/workflows.test.ts`.
