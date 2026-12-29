-- seed.sql
-- Synthetic-only development seed data for PropertySphere (idempotent).
-- Placeholder bcrypt hash below corresponds to test password "Password123!" (cost 10).

BEGIN;

-- 1. Users (9 users across all 6 roles)
INSERT INTO users (id, email, password_hash, full_name, phone, role, is_active) VALUES
  ('10000000-0000-4000-8000-000000000001', 'owner1@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Aarav Mehta', '+91-9000000001', 'OWNER', TRUE),
  ('10000000-0000-4000-8000-000000000002', 'owner2@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Kavita Rao', '+91-9000000002', 'OWNER', TRUE),
  ('10000000-0000-4000-8000-000000000003', 'broker1@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Rohan Kapoor', '+91-9000000003', 'BROKER', TRUE),
  ('10000000-0000-4000-8000-000000000004', 'broker2@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Neha Verma', '+91-9000000004', 'BROKER', TRUE),
  ('10000000-0000-4000-8000-000000000005', 'tenant1@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Siddharth Nair', '+91-9000000005', 'ACTIVE_TENANT', TRUE),
  ('10000000-0000-4000-8000-000000000006', 'tenant2@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Priya Deshmukh', '+91-9000000006', 'ACTIVE_TENANT', TRUE),
  ('10000000-0000-4000-8000-000000000007', 'prospect1@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Vikram Joshi', '+91-9000000007', 'PROSPECTIVE_TENANT', TRUE),
  ('10000000-0000-4000-8000-000000000008', 'facility1@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Manoj Kulkarni', '+91-9000000008', 'FACILITY_MANAGER', TRUE),
  ('10000000-0000-4000-8000-000000000009', 'admin@propertysphere.example', '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy', 'Ananya Iyer', '+91-9000000009', 'ADMIN', TRUE)
ON CONFLICT (id) DO NOTHING;

-- 2. Properties (3 properties with coordinates)
INSERT INTO properties (id, owner_id, name, address_line1, city, state, postal_code, country, latitude, longitude, property_type, total_units, description) VALUES
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'Emerald Heights', '14 Residency Road', 'Bengaluru', 'KA', '560025', 'IN', 12.971599, 77.594563, 'APARTMENT', 4, 'Modern mid-rise residential complex near central business district.'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', 'Harborview Suites', '88 Marine Drive', 'Mumbai', 'MH', '400020', 'IN', 18.943888, 72.823059, 'CONDOMINIUM', 2, 'Waterfront apartments with 24/7 facility support.'),
  ('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000002', 'Deccan Courtyard', '42 Jubilee Hills', 'Hyderabad', 'TS', '500033', 'IN', 17.432523, 78.407015, 'TOWNHOUSE', 2, 'Quiet gated courtyard residences with dedicated parking.')
ON CONFLICT (id) DO NOTHING;

-- 3. Units (8 units)
INSERT INTO units (id, property_id, unit_number, floor, bedrooms, bathrooms, area_sqft, base_rent, security_deposit, status) VALUES
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'A-101', 1, 2, 2.0, 1150, 38000.00, 150000.00, 'OCCUPIED'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'A-102', 1, 1, 1.0, 720, 26000.00, 100000.00, 'AVAILABLE'),
  ('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'A-201', 2, 3, 2.5, 1520, 48000.00, 200000.00, 'RESERVED'),
  ('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000001', 'A-202', 2, 2, 2.0, 1180, 39500.00, 150000.00, 'MAINTENANCE'),
  ('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', 'H-501', 5, 2, 2.0, 1300, 75000.00, 300000.00, 'OCCUPIED'),
  ('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000002', 'H-502', 5, 3, 3.0, 1750, 98000.00, 400000.00, 'AVAILABLE'),
  ('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000003', 'D-01', 0, 3, 3.0, 1900, 55000.00, 220000.00, 'AVAILABLE'),
  ('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000003', 'D-02', 0, 2, 2.0, 1400, 42000.00, 160000.00, 'AVAILABLE')
ON CONFLICT (id) DO NOTHING;

-- 4. Listings (6 listings) & Listing History
INSERT INTO listings (id, unit_id, broker_id, title, description, monthly_rent, deposit_amount, available_from, status, published_at) VALUES
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'Bright 1BHK at Emerald Heights', 'East-facing unit with modular kitchen and balcony.', 26000.00, 100000.00, '2027-01-15', 'ACTIVE', NOW() - INTERVAL '10 days'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'Spacious 3BHK Corner Suite', 'Corner unit with dual balconies and covered parking.', 48000.00, 200000.00, '2027-02-01', 'PAUSED', NOW() - INTERVAL '20 days'),
  ('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000004', '2BHK Renovation In-Progress', 'Freshly painted unit undergoing plumbing upgrade.', 39500.00, 150000.00, '2027-03-01', 'DRAFT', NULL),
  ('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000004', 'Sea-Facing 3BHK at Harborview', 'Panoramic sea view with concierge access.', 98000.00, 400000.00, '2027-01-10', 'ACTIVE', NOW() - INTERVAL '5 days'),
  ('40000000-0000-4000-8000-000000000005', '30000000-0000-4000-8000-000000000007', '10000000-0000-4000-8000-000000000003', 'Garden Townhouse D-01', 'Private patio and two-car garage.', 55000.00, 220000.00, '2027-01-05', 'ACTIVE', NOW() - INTERVAL '14 days'),
  ('40000000-0000-4000-8000-000000000006', '30000000-0000-4000-8000-000000000008', NULL, 'Courtyard 2BHK D-02', 'Ground-floor townhouse unit.', 42000.00, 160000.00, '2026-10-01', 'ARCHIVED', NOW() - INTERVAL '90 days')
ON CONFLICT (id) DO NOTHING;

INSERT INTO listing_history (id, listing_id, changed_by, old_status, new_status, old_rent, new_rent, reason) VALUES
  ('41000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', 'DRAFT', 'ACTIVE', 25000.00, 26000.00, 'Published after market rent calibration'),
  ('41000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', 'ACTIVE', 'PAUSED', 48000.00, 48000.00, 'Paused while reviewing approved applicant')
ON CONFLICT (id) DO NOTHING;

-- 5. Inquiries, Site Visits & Applications
INSERT INTO inquiries (id, listing_id, prospective_tenant_id, message, status) VALUES
  ('50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000007', 'Is covered two-wheeler parking included in the rent?', 'RESPONDED'),
  ('50000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000007', 'Available for a weekend walkthrough?', 'OPEN')
ON CONFLICT (id) DO NOTHING;

INSERT INTO site_visits (id, inquiry_id, listing_id, broker_id, visitor_id, scheduled_at, status, notes) VALUES
  ('51000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000007', NOW() + INTERVAL '2 days', 'SCHEDULED', 'Visitor prefers afternoon slot.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO applications (id, unit_id, listing_id, applicant_id, monthly_income, employment_info, move_in_date, status, reviewed_by, decision_notes) VALUES
  ('52000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', NULL, '10000000-0000-4000-8000-000000000005', 145000.00, '{"employer":"TechCorp","role":"Staff Engineer"}'::jsonb, '2026-01-01', 'APPROVED', '10000000-0000-4000-8000-000000000001', 'Income and references verified.'),
  ('52000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', '40000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000007', 95000.00, '{"employer":"FinServe","role":"Product Analyst"}'::jsonb, '2027-01-15', 'SUBMITTED', NULL, NULL),
  ('52000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000006', '40000000-0000-4000-8000-000000000004', '10000000-0000-4000-8000-000000000007', 120000.00, '{"employer":"FinServe","role":"Product Analyst"}'::jsonb, '2027-01-10', 'REJECTED', '10000000-0000-4000-8000-000000000001', 'Income-to-rent ratio below threshold.')
ON CONFLICT (id) DO NOTHING;

-- 6. Leases (ACTIVE, non-overlapping RENEWED, and EXPIRED)
INSERT INTO leases (id, unit_id, application_id, tenant_id, owner_id, start_date, end_date, monthly_rent, deposit_amount, status, signed_at, activated_at) VALUES
  ('60000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '2026-01-01', '2027-01-01', 38000.00, 150000.00, 'ACTIVE', '2025-12-20T10:00:00Z', '2026-01-01T00:00:00Z'),
  ('60000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', NULL, '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000001', '2027-01-01', '2028-01-01', 40000.00, 150000.00, 'RENEWED', '2026-12-15T11:30:00Z', NULL),
  ('60000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000005', NULL, '10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000001', '2025-01-01', '2026-01-01', 72000.00, 288000.00, 'EXPIRED', '2024-12-18T09:00:00Z', '2025-01-01T00:00:00Z')
ON CONFLICT (id) DO NOTHING;

-- 7. Occupants
INSERT INTO occupants (id, lease_id, full_name, relationship, email, phone, is_primary) VALUES
  ('61000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Siddharth Nair', 'PRIMARY_TENANT', 'tenant1@propertysphere.example', '+91-9000000005', TRUE),
  ('61000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', 'Meera Nair', 'SPOUSE', 'meera.nair@propertysphere.example', '+91-9000000015', FALSE)
ON CONFLICT (id) DO NOTHING;

-- 8. Rent Schedules (PAID, DUE, OVERDUE)
INSERT INTO rent_schedules (id, lease_id, period_start, period_end, due_date, amount_due, amount_paid, status) VALUES
  ('62000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '2026-11-01', '2026-12-01', '2026-11-05', 38000.00, 38000.00, 'PAID'),
  ('62000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', '2026-12-01', '2027-01-01', '2026-12-05', 38000.00, 0.00, 'OVERDUE'),
  ('62000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000002', '2027-01-01', '2027-02-01', '2027-01-05', 40000.00, 0.00, 'DUE')
ON CONFLICT (id) DO NOTHING;

-- 9. Deposits & Payments
INSERT INTO deposits (id, lease_id, amount_required, amount_held, deductions, refunded_amount, status) VALUES
  ('63000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 150000.00, 150000.00, 0.00, 0.00, 'HELD'),
  ('63000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000003', 288000.00, 0.00, 12000.00, 276000.00, 'PARTIALLY_REFUNDED')
ON CONFLICT (id) DO NOTHING;

INSERT INTO payments (id, lease_id, rent_schedule_id, deposit_id, payer_id, amount, currency, idempotency_key, provider_ref, status, paid_at) VALUES
  ('64000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', NULL, '63000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000005', 150000.00, 'INR', 'idem-deposit-6001', 'sbx_pay_deposit_001', 'SUCCEEDED', '2025-12-22T14:00:00Z'),
  ('64000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000001', '62000000-0000-4000-8000-000000000001', NULL, '10000000-0000-4000-8000-000000000005', 38000.00, 'INR', 'idem-rent-2026-11', 'sbx_pay_rent_001', 'SUCCEEDED', '2026-11-03T09:15:00Z')
ON CONFLICT (id) DO NOTHING;

-- 10. Maintenance Requests (3 requests)
INSERT INTO maintenance_requests (id, unit_id, lease_id, reported_by, assigned_to, title, description, priority, status, estimated_cost, actual_cost, resolved_at) VALUES
  ('70000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000005', '10000000-0000-4000-8000-000000000008', 'Kitchen sink slow drain', 'Water drains slowly in the main kitchen sink.', 'MEDIUM', 'IN_PROGRESS', 1500.00, NULL, NULL),
  ('70000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000004', NULL, '10000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000008', 'Bathroom waterproofing & pipe replacement', 'Scheduled pre-listing plumbing overhaul.', 'HIGH', 'ASSIGNED', 18000.00, NULL, NULL),
  ('70000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000005', '60000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000006', '10000000-0000-4000-8000-000000000008', 'AC filter servicing', 'Quarterly HVAC filter cleaning completed.', 'LOW', 'RESOLVED', 1200.00, 1100.00, NOW() - INTERVAL '30 days')
ON CONFLICT (id) DO NOTHING;

-- 11. Sample Documents
INSERT INTO documents (id, owner_id, unit_id, lease_id, maintenance_id, storage_key, file_name, mime_type, size_bytes, visibility_scope) VALUES
  ('80000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', NULL, 'leases/60000000-0000-4000-8000-000000000001/signed-agreement.pdf', 'signed-agreement.pdf', 'application/pdf', 245760, 'LEASE_PARTIES'),
  ('80000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000008', '30000000-0000-4000-8000-000000000004', NULL, '70000000-0000-4000-8000-000000000002', 'maintenance/70000000-0000-4000-8000-000000000002/vendor-quote.pdf', 'vendor-quote.pdf', 'application/pdf', 102400, 'INTERNAL')
ON CONFLICT (id) DO NOTHING;

-- 12. Initial Audit Logs (insert-only; idempotent check via NOT EXISTS)
INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, old_values, new_values, request_id)
SELECT '10000000-0000-4000-8000-000000000009', 'SEED_INITIALIZED', 'SYSTEM', 'propertysphere-db', NULL, '{"version":"004"}'::jsonb, 'seed-init-001'
WHERE NOT EXISTS (
  SELECT 1 FROM audit_logs WHERE request_id = 'seed-init-001'
);

COMMIT;
