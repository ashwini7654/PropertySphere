# Deployment & Operations Guide

## 1. HTTPS / TLS Reverse Proxy Setup
In production (e.g., `propertysphere.gatego.in`), terminate TLS 1.2/1.3 at the edge load balancer or Certbot-managed Nginx server block listening on `:443`, redirecting `:80` to HTTPS, and proxying to the internal Docker Compose services:
- `/` -> `web:3000`
- `/api/v1/` -> `api:4000`
- `/intel/` -> `property-intel:8000/`

Forward `X-Request-Id`, `X-Real-IP`, `X-Forwarded-For`, and `X-Forwarded-Proto: https`.

## 2. Environment Separation & Private Networking
- **Internal Network**: `postgres` and `redis` run exclusively on the private `propertysphere_net` bridge network without public host port bindings in `docker-compose.yml`.
- **Secrets**: Never commit `.env`. Inject `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `WEBHOOK_SIGNING_SECRET` via environment secrets in production (`NODE_ENV=production` fails fast if secrets are missing or too short).

## 3. Backup & Restore Verification
- Create backup:
  `DATABASE_URL=postgresql://... sh infra/docker/backup.sh`
- Restore into a staging/test database:
  `DATABASE_URL=postgresql://... sh infra/docker/restore.sh ./backups/propertysphere_<timestamp>.dump`
- Verify post-restore invariants:
  `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f infra/migrations/verify_constraints.sql`

## 4. Sandbox / Mocked Integrations Notice
All external service adapters in `apps/api/src/integrations/` operate in **sandbox mode** for safe local and staging execution:
- **Maps (`mapsAdapter.ts`)**: Deterministic city-level coordinate lookup and static preview URL.
- **Storage (`storageAdapter.ts`)**: HMAC-signed local sandbox access URLs rather than live S3 presigned URLs.
- **E-Signature (`esignAdapter.ts`)**: Explicitly returns `isLegallyBinding: false` with synthetic envelope IDs.
- **Payments (`paymentAdapter.ts`)**: Simulated payment intents (`isRealCharge: false`) with `idempotency_key` deduplication.
- **Notifications (`notificationAdapter.ts`)**: In-memory delivery log without sending external email/SMS traffic.
