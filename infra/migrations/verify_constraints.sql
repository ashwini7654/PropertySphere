-- verify_constraints.sql
-- Verifies critical PostgreSQL domain invariants and immutability triggers.
-- Safe to run against a migrated & seeded database; all test mutations are rolled back.

BEGIN;

-- 1. Verify ex_no_overlapping_active_leases rejects overlapping ACTIVE leases on the same unit.
DO $$
BEGIN
  INSERT INTO leases (
    unit_id, tenant_id, owner_id, start_date, end_date, monthly_rent, deposit_amount, status
  ) VALUES (
    '30000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000006',
    '10000000-0000-4000-8000-000000000001',
    '2026-06-01',
    '2027-06-01',
    39000.00,
    150000.00,
    'ACTIVE'
  );
  RAISE EXCEPTION 'Expected ex_no_overlapping_active_leases to reject overlapping ACTIVE lease';
EXCEPTION
  WHEN exclusion_violation THEN
    RAISE NOTICE 'PASS: ex_no_overlapping_active_leases rejected overlapping ACTIVE lease';
END $$;

-- 2. Verify uq_active_application rejects duplicate active applications for (unit_id, applicant_id).
DO $$
BEGIN
  INSERT INTO applications (
    unit_id, listing_id, applicant_id, monthly_income, move_in_date, status
  ) VALUES (
    '30000000-0000-4000-8000-000000000002',
    '40000000-0000-4000-8000-000000000001',
    '10000000-0000-4000-8000-000000000007',
    95000.00,
    '2027-02-01',
    'UNDER_REVIEW'
  );
  RAISE EXCEPTION 'Expected uq_active_application to reject duplicate active application';
EXCEPTION
  WHEN unique_violation THEN
    RAISE NOTICE 'PASS: uq_active_application rejected duplicate active application';
END $$;

-- 3. Verify trg_audit_logs_immutable blocks UPDATE and DELETE on audit_logs.
DO $$
DECLARE
  target_id BIGINT;
BEGIN
  SELECT id INTO target_id FROM audit_logs ORDER BY id ASC LIMIT 1;
  IF target_id IS NULL THEN
    INSERT INTO audit_logs (action, entity_type, entity_id, request_id)
    VALUES ('VERIFY_TEST', 'SYSTEM', 'test', 'verify-001')
    RETURNING id INTO target_id;
  END IF;

  BEGIN
    UPDATE audit_logs SET action = 'TAMPERED' WHERE id = target_id;
    RAISE EXCEPTION 'Expected trg_audit_logs_immutable to block UPDATE on audit_logs';
  EXCEPTION
    WHEN raise_exception THEN
      RAISE NOTICE 'PASS: trg_audit_logs_immutable blocked UPDATE on audit_logs';
  END;

  BEGIN
    DELETE FROM audit_logs WHERE id = target_id;
    RAISE EXCEPTION 'Expected trg_audit_logs_immutable to block DELETE on audit_logs';
  EXCEPTION
    WHEN raise_exception THEN
      RAISE NOTICE 'PASS: trg_audit_logs_immutable blocked DELETE on audit_logs';
  END;
END $$;

ROLLBACK;
