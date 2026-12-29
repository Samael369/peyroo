# Deployment Design & Operational Topology: Peyroo Mentorship Platform

**Project Working Title:** Peyroo (پیرو)  
**Academic Course:** Software Analysis and Design (SSAD) | Fall 1405  
**Document Identifier:** `docs/design/DEPLOYMENT_DESIGN.md`  
**Status:** `[UPDATED - DOCKER COMPOSE / VPS]`  
**Date:** Dey 1405 / December 2026  
**Document Version:** 2.0  

---

## 1. Overview & Deployment Philosophy

In accordance with the academic constraints documented in [`ASSIGNMENT_ANALYSIS.md`](../assignment/ASSIGNMENT_ANALYSIS.md), the deployment architecture is designed to:
1. Provide a public **HTTPS** endpoint on a custom domain accessible worldwide for milestone demonstrations and final defense (Presentation 3).
2. Operate self-contained on a **single Linux VPS** using `docker-compose.yml`, avoiding third-party PaaS verification barriers (Render, Neon, Upstash) and idle cold starts.
3. Eliminate operational complexity by avoiding multi-cluster Kubernetes orchestration or distributed message brokers while running `caddy`, `app`, `postgres`, and `redis` inside one isolated Docker network.

---

## 2. Physical Deployment Topology

```mermaid
deploymentDiagram
    actor UserClient as Web Browser (Desktop / Mobile)
    
    node VPS as Linux VPS Host (Ubuntu 22.04/24.04 + Docker Compose) {
        node ProxyContainer as caddy (caddy:2-alpine) {
            artifact SSLCert as Automated Let's Encrypt TLS Certificate
        }

        node AppContainer as app (Multi-stage Node 22 Dockerfile) {
            component FrontendAssets as Built SPA Static Assets (frontend/dist)
            component BackendService as Express + TypeScript API (:4000)
            component EmbeddedScheduler as In-Process Maintenance Timer
        }

        node DatabaseContainer as postgres (postgres:16-alpine) {
            database PostgreSQL as PostgreSQL 16 (pg_data volume)
        }

        node RedisContainer as redis (redis:7-alpine) {
            database Redis as Redis 7 (redis_data volume, AOF)
        }
    }

    node ExternalServices as External Infrastructure Interfaces {
        component MockBankSimulator as Mock Payment Gateway Routes (/api/mock-gateway)
        component VideoProvider as External Video Servers (Jitsi / Google Meet)
    }

    UserClient -->|HTTPS :443 / HTTP :80| ProxyContainer
    ProxyContainer -->|Reverse Proxy :4000| AppContainer

    BackendService -->|Internal Docker Network :5432| DatabaseContainer
    BackendService -->|Internal Docker Network :6379| RedisContainer
    EmbeddedScheduler -->|Periodic Expiration & Settlement Tasks| DatabaseContainer

    AppContainer --- MockBankSimulator
    UserClient -.->|User Joins Session Meeting URL| VideoProvider
```

---

## 3. Node Specifications & Component Allocation

### 3.1 Edge / Reverse Proxy Tier (`caddy`)
- **Role:** Terminates public TLS/HTTPS on ports `80` and `443`, redirects HTTP to HTTPS, automatically provisions and renews Let's Encrypt certificates for `DOMAIN`, and proxies traffic to `app:4000`.
- **Persistence:** Stores TLS certificates and state in named volumes `caddy_data` and `caddy_config`.
- **Port / Protocol:** HTTP (80) and HTTPS (443).

### 3.2 Application Server Tier (`app`)
- **Role:** Executes backend API routes, serves built React + Vite static assets (`frontend/dist`) on a single origin, coordinates ACID transactions, and runs periodic background maintenance.
- **Container / Runtime:** Multi-stage non-root Node.js 22 (`node:22-bookworm-slim`) image built from the root [Dockerfile](../../Dockerfile) with `/api/health` healthcheck.
- **Memory Allocation:** ~150–300 MiB runtime (recommended VPS: 2 GiB RAM; 1 GiB RAM works with a 2 GiB swap file during image build).
- **Network Exposure:** Exposed only internally (`expose: ["4000"]`) to the `caddy` container; not reachable directly from the public internet.

### 3.3 Database Tier (`postgres`)
- **Role:** Persistent ACID storage, relational constraints (`btree_gist` exclusion constraints, partial unique indexes), and row-level lock coordinator.
- **Engine:** `postgres:16-alpine` with healthcheck (`pg_isready`) and persistent volume `pg_data`.
- **Migrations:** Executed explicitly after container startup via `docker compose exec app node dist/infrastructure/db/migrate.js`.

### 3.4 Ephemeral Cache & Revocation Tier (`redis`)
- **Role:** 15-minute slot hold locks (`SET NX EX 900`), JWT logout revocation blacklist (`auth:revoked:<jti>`), rate limiting, and short-lived reset tokens.
- **Engine:** `redis:7-alpine` with AOF persistence (`--appendonly yes`), healthcheck (`redis-cli ping`), and persistent volume `redis_data`.

### 3.5 Mock Payment Gateway Interface
- **Role:** Simulates external bank card processing, transaction receipts, and signed HMAC-SHA256 webhook callbacks.
- **Deployment Option:** Enabled via `ENABLE_MOCK_GATEWAY=true` inside the application container for academic demonstration without live banking permits.

---

## 4. Operational Configuration & Targets

| Component | Image / Build | Internal / Public Ports | Persistent Volume |
|---|---|---|---|
| **Reverse Proxy (`caddy`)** | `caddy:2-alpine` | Public `80`, `443` | `caddy_data`, `caddy_config` |
| **Application (`app`)** | Root `Dockerfile` (Node 22) | Internal `4000` only | — (stateless) |
| **Relational DB (`postgres`)** | `postgres:16-alpine` | Internal `5432` only | `pg_data` |
| **Cache (`redis`)** | `redis:7-alpine` | Internal `6379` only | `redis_data` |

### 4.1 Environment Configuration
- All secrets (`POSTGRES_PASSWORD`, `JWT_SECRET`, `WEBHOOK_SIGNING_SECRET`) and `DOMAIN` are provided via a server-local `.env` file based on [`.env.production.example`](../../.env.production.example) and never committed to Git.
- `ALLOWED_ORIGINS` is derived from `https://${DOMAIN}` and `COOKIE_SECURE` is enforced as `"true"` for HTTPS cookie security.

### 4.2 Cold-Start & Availability
- Unlike sleeping free-tier PaaS services, the Docker Compose VPS stack stays continuously running (`restart: unless-stopped`), eliminating 30–50 second cold starts during live defense presentations.
