-- 003_rental_lifecycle.sql
-- Inquiries, site visits, applications, leases (with exclusion constraint), occupants,
-- rent schedules, deposits, and payments.

CREATE TABLE IF NOT EXISTS inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  prospective_tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  status inquiry_status NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS site_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inquiry_id UUID REFERENCES inquiries(id) ON DELETE SET NULL,
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  broker_id UUID REFERENCES users(id) ON DELETE SET NULL,
  visitor_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scheduled_at TIMESTAMPTZ NOT NULL,
  status visit_status NOT NULL DEFAULT 'SCHEDULED',
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS applications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  listing_id UUID REFERENCES listings(id) ON DELETE SET NULL,
  applicant_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  monthly_income NUMERIC(12, 2) NOT NULL CHECK (monthly_income >= 0),
  employment_info JSONB NOT NULL DEFAULT '{}'::jsonb,
  move_in_date DATE NOT NULL,
  status application_status NOT NULL DEFAULT 'SUBMITTED',
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  decision_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_application
  ON applications (unit_id, applicant_id)
  WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED');

CREATE TABLE IF NOT EXISTS leases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE RESTRICT,
  application_id UUID UNIQUE REFERENCES applications(id) ON DELETE SET NULL,
  tenant_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  monthly_rent NUMERIC(12, 2) NOT NULL CHECK (monthly_rent > 0),
  deposit_amount NUMERIC(12, 2) NOT NULL CHECK (deposit_amount >= 0),
  status lease_status NOT NULL DEFAULT 'DRAFT',
  signed_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_date > start_date)
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'ex_no_overlapping_active_leases'
  ) THEN
    ALTER TABLE leases
      ADD CONSTRAINT ex_no_overlapping_active_leases
      EXCLUDE USING gist (
        unit_id WITH =,
        daterange(start_date, end_date, '[)') WITH &&
      )
      WHERE (status IN ('ACTIVE', 'RENEWED'));
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS occupants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  relationship TEXT NOT NULL,
  email TEXT,
  phone TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS rent_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL REFERENCES leases(id) ON DELETE CASCADE,
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  due_date DATE NOT NULL,
  amount_due NUMERIC(12, 2) NOT NULL CHECK (amount_due > 0),
  amount_paid NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount_paid >= 0),
  status rent_status NOT NULL DEFAULT 'DUE',
  CHECK (period_end > period_start),
  UNIQUE (lease_id, period_start)
);

CREATE TABLE IF NOT EXISTS deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID NOT NULL UNIQUE REFERENCES leases(id) ON DELETE CASCADE,
  amount_required NUMERIC(12, 2) NOT NULL CHECK (amount_required >= 0),
  amount_held NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (amount_held >= 0),
  deductions NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (deductions >= 0),
  refunded_amount NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  status deposit_status NOT NULL DEFAULT 'HELD',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lease_id UUID REFERENCES leases(id) ON DELETE SET NULL,
  rent_schedule_id UUID REFERENCES rent_schedules(id) ON DELETE SET NULL,
  deposit_id UUID REFERENCES deposits(id) ON DELETE SET NULL,
  payer_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  idempotency_key TEXT NOT NULL UNIQUE,
  provider_ref TEXT,
  status payment_status NOT NULL DEFAULT 'PENDING',
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inquiries_listing_id ON inquiries (listing_id);
CREATE INDEX IF NOT EXISTS idx_inquiries_tenant_id ON inquiries (prospective_tenant_id);
CREATE INDEX IF NOT EXISTS idx_site_visits_listing_scheduled ON site_visits (listing_id, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_applications_unit_status ON applications (unit_id, status);
CREATE INDEX IF NOT EXISTS idx_applications_applicant_id ON applications (applicant_id);
CREATE INDEX IF NOT EXISTS idx_leases_unit_status ON leases (unit_id, status);
CREATE INDEX IF NOT EXISTS idx_leases_tenant_id ON leases (tenant_id);
CREATE INDEX IF NOT EXISTS idx_leases_owner_id ON leases (owner_id);
CREATE INDEX IF NOT EXISTS idx_occupants_lease_id ON occupants (lease_id);
CREATE INDEX IF NOT EXISTS idx_rent_schedules_status_due_date ON rent_schedules (status, due_date);
CREATE INDEX IF NOT EXISTS idx_payments_lease_id ON payments (lease_id);
CREATE INDEX IF NOT EXISTS idx_payments_payer_id ON payments (payer_id);
