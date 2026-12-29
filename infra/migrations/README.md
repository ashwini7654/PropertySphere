# PostgreSQL Migrations & Seeds (`infra/migrations`)

Ordered, idempotent PostgreSQL 16+ schema migrations, synthetic seed data, constraint verification, and migration runner for PropertySphere.

## Migration Files

| Order | File | Scope |
| --- | --- | --- |
| `001` | `001_extensions_and_enums.sql` | Enables `pgcrypto` & `btree_gist`; creates domain enum types idempotently |
| `002` | `002_identity_and_properties.sql` | `users`, `refresh_tokens`, `properties`, `units`, `listings`, `listing_history` + indexes |
| `003` | `003_rental_lifecycle.sql` | `inquiries`, `site_visits`, `applications`, `leases`, `occupants`, `rent_schedules`, `deposits`, `payments` + domain invariants |
| `004` | `004_operations_and_audit.sql` | `maintenance_requests`, `documents`, `webhooks_log`, `audit_logs` + immutability trigger |

## Entity-Relationship Overview

- **Identity & Portfolio**: `users` own `properties`, which contain `units`. `units` are marketed via `listings` (optionally assigned to a `BROKER` user), with rent/status changes tracked in `listing_history`.
- **Rental Lifecycle**: Prospective tenants submit `inquiries`, book `site_visits`, and file `applications` for a `unit`. Approved applications convert into `leases` with `occupants`, monthly `rent_schedules`, a `deposits` ledger, and idempotent `payments`.
- **Operations & Audit**: `maintenance_requests` track unit/lease repairs, `documents` store file metadata, `webhooks_log` deduplicates external provider events, and `audit_logs` records an append-only trail.

## Critical Domain Invariants & Concurrency Rationale

1. **No Overlapping Active/Renewed Leases (`ex_no_overlapping_active_leases`)**:
   Enforced at the database layer using a GiST exclusion constraint (`btree_gist`) on `(unit_id WITH =, daterange(start_date, end_date, '[)') WITH &&)` filtered to `status IN ('ACTIVE', 'RENEWED')`. Even under concurrent transactions, PostgreSQL serializes conflicting lease activations for the same unit and date range. Half-open `[)` ranges allow back-to-back renewals (e.g., `2026-01-01..2027-01-01` followed by `2027-01-01..2028-01-01`).
2. **Single Active Application per Applicant & Unit (`uq_active_application`)**:
   Partial unique index on `(unit_id, applicant_id) WHERE status IN ('SUBMITTED', 'UNDER_REVIEW', 'APPROVED')` prevents duplicate in-flight applications while still allowing re-application after `REJECTED` or `WITHDRAWN`.
3. **Append-Only Audit Trail (`trg_audit_logs_immutable`)**:
   A `BEFORE UPDATE OR DELETE` trigger on `audit_logs` raises an exception so audit history cannot be altered or deleted.

## Synthetic Seed Data

`seed.sql` inserts synthetic-only test records across all 6 `user_role` values (2 owners, 2 brokers, 2 active tenants, 1 prospective tenant, 1 facility manager, 1 admin), 3 properties, 8 units, 6 listings, inquiries, site visits, applications, 3 leases (active, non-overlapping renewed, expired), rent schedules, deposits, payments, maintenance requests, documents, and an initial audit log entry.

All seeded users share the placeholder bcrypt hash:
`$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy` (test password: `Password123!`).

## Running Migrations & Seeds

Requires `DATABASE_URL` and the `pg` package installed in the workspace:

```bash
# Apply pending migrations
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/propertysphere node infra/migrations/migrate.mjs

# Apply pending migrations and load synthetic seed data
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/propertysphere node infra/migrations/migrate.mjs --seed

# Apply migrations, seed, and run constraint verification (rolled back)
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/propertysphere node infra/migrations/migrate.mjs --seed --verify
```

You can also run `verify_constraints.sql` directly with `psql`:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f infra/migrations/verify_constraints.sql
```
