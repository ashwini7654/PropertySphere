# PropertySphere

PropertySphere is a full-stack **Property Listings, Rental Lifecycle & Facility Management Platform** organized as a multi-service monorepo.

## Architecture Summary

PropertySphere separates user-facing web workflows, transactional REST APIs, and analytical intelligence into dedicated services backed by PostgreSQL and Redis:

- **Web (`apps/web`)**: Next.js 15 App Router frontend with TypeScript and Tailwind CSS for property discovery, tenant/landlord portals, and facility management dashboards.
- **API (`apps/api`)**: Node.js + Express REST API (`/api/v1`) handling authentication, RBAC, listings, rental applications, leases, payments, and maintenance tickets.
- **Property Intel (`apps/property-intel`)**: Python 3.13 + FastAPI microservice providing rent estimation, maintenance triage scoring, and portfolio analytics.
- **Shared (`packages/shared`)**: Shared TypeScript types, error codes, and constants used across the TypeScript workspaces.
- **Infrastructure (`infra/`)**: Dockerfiles, Nginx reverse proxy configs, Prometheus metrics, and ordered PostgreSQL migrations.

## Service Ownership

| Service / Component | Stack | Port / Endpoint | Primary Ownership |
| --- | --- | --- | --- |
| Web (`apps/web`) | Next.js 15, TypeScript, Tailwind CSS | `3000` | UI, SSR/App Router pages, client state |
| Express API (`apps/api`) | Node.js, Express, TypeScript | `4000` (`/api/v1`) | Auth, RBAC, core domain CRUD, workflows |
| FastAPI Intel (`apps/property-intel`) | Python 3.13, FastAPI, Pydantic | `8000` | Pricing signals, triage classification, analytics |
| PostgreSQL | PostgreSQL 16+ | `5432` | Primary relational data store & migrations |
| Redis | Redis 7+ | `6379` | Caching, rate limiting, session/queue state |

## Prerequisites

- **Node.js**: `>= 20.x` (LTS) and **npm**: `>= 10.x`
- **Python**: `3.13+`
- **PostgreSQL**: `16+`
- **Redis**: `7+`
- **Docker & Docker Compose** (optional for containerized local stack)

## Local Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/ashwini7654/PropertySphere.git
   cd PropertySphere
   ```

2. **Configure environment variables**
   ```bash
   cp .env.example .env
   ```
   Update `.env` with local development secrets (never commit `.env`).

3. **Install JavaScript/TypeScript workspace dependencies**
   ```bash
   npm install
   ```

4. **Set up the Python Property Intelligence environment**
   ```bash
   cd apps/property-intel
   python -m venv .venv
   # Windows PowerShell: .venv\Scripts\Activate.ps1
   # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   ```

5. **Run workspace checks**
   ```bash
   npm run build
   npm run lint
   npm run test
   ```
