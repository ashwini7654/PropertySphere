# PropertySphere Architecture

## 1. System Architecture & Service Ownership

```mermaid
flowchart LR
  Client[Browser / API Client] --> Nginx[Nginx Reverse Proxy :80]
  Nginx -->|/| Web[Next.js 15 Web :3000]
  Nginx -->|/api/v1/| API[Express REST API :4000]
  Nginx -->|/intel/| Intel[FastAPI Property Intel :8000]
  API --> PG[(PostgreSQL 16)]
  API --> Redis[(Redis 7)]
  Worker[Background Worker] --> PG
  Worker --> Redis
  Intel -. read-only .-> PG
```

## 2. Database Entity-Relationship Overview

```mermaid
erDiagram
  USERS ||--o{ PROPERTIES : owns
  PROPERTIES ||--o{ UNITS : contains
  UNITS ||--o{ LISTINGS : markets
  LISTINGS ||--o{ INQUIRIES : receives
  LISTINGS ||--o{ SITE_VISITS : schedules
  UNITS ||--o{ APPLICATIONS : receives
  APPLICATIONS ||--o| LEASES : converts_to
  UNITS ||--o{ LEASES : leased_under
  LEASES ||--o{ RENT_SCHEDULES : bills
  LEASES ||--|| DEPOSITS : secures
  LEASES ||--o{ PAYMENTS : records
  UNITS ||--o{ MAINTENANCE_REQUESTS : tracks
```

## 3. Lease Activation & Webhook Data Flow

```mermaid
sequenceDiagram
  participant Owner
  participant API as Express API
  participant ESign as Sandbox E-Sign
  participant DB as PostgreSQL

  Owner->>API: POST /api/v1/integrations/esign/envelope
  API->>ESign: Create non-binding envelope
  ESign-->>API: envelopeId (isLegallyBinding=false)
  API->>DB: Update lease DRAFT -> PENDING_SIGNATURE
  Owner->>API: POST /api/v1/lifecycle/leases/:id/activate
  API->>DB: BEGIN + SELECT unit FOR UPDATE
  API->>DB: UPDATE lease -> ACTIVE (ex_no_overlapping_active_leases)
  API->>DB: INSERT rent_schedules + deposits + unit OCCUPIED
  API->>DB: INSERT audit_logs + COMMIT
  API-->>Owner: 200 OK (ACTIVE)
```
