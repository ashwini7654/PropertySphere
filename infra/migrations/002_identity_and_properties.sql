-- 002_identity_and_properties.sql
-- Identity, authentication tokens, properties, units, listings, and listing history.

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'PROSPECTIVE_TENANT',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS refresh_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  address_line1 TEXT NOT NULL,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'IN',
  latitude NUMERIC(9, 6),
  longitude NUMERIC(9, 6),
  property_type TEXT NOT NULL,
  total_units INTEGER NOT NULL CHECK (total_units >= 0),
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_number TEXT NOT NULL,
  floor INTEGER NOT NULL DEFAULT 0,
  bedrooms INTEGER NOT NULL DEFAULT 1 CHECK (bedrooms >= 0),
  bathrooms NUMERIC(3, 1) NOT NULL DEFAULT 1.0 CHECK (bathrooms >= 0),
  area_sqft INTEGER NOT NULL CHECK (area_sqft > 0),
  base_rent NUMERIC(12, 2) NOT NULL CHECK (base_rent >= 0),
  security_deposit NUMERIC(12, 2) NOT NULL CHECK (security_deposit >= 0),
  status unit_status NOT NULL DEFAULT 'AVAILABLE',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (property_id, unit_number)
);

CREATE TABLE IF NOT EXISTS listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  broker_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  monthly_rent NUMERIC(12, 2) NOT NULL CHECK (monthly_rent > 0),
  deposit_amount NUMERIC(12, 2) NOT NULL CHECK (deposit_amount >= 0),
  available_from DATE NOT NULL,
  status listing_status NOT NULL DEFAULT 'DRAFT',
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS listing_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
  changed_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  old_status listing_status,
  new_status listing_status NOT NULL,
  old_rent NUMERIC(12, 2),
  new_rent NUMERIC(12, 2),
  reason TEXT,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens (user_id);
CREATE INDEX IF NOT EXISTS idx_properties_owner_id ON properties (owner_id);
CREATE INDEX IF NOT EXISTS idx_properties_city_coords ON properties (city, latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_units_property_status ON units (property_id, status);
CREATE INDEX IF NOT EXISTS idx_listings_unit_id ON listings (unit_id);
CREATE INDEX IF NOT EXISTS idx_listings_broker_id ON listings (broker_id);
CREATE INDEX IF NOT EXISTS idx_listings_status_rent ON listings (status, monthly_rent);
CREATE INDEX IF NOT EXISTS idx_listing_history_listing_id ON listing_history (listing_id, changed_at DESC);
