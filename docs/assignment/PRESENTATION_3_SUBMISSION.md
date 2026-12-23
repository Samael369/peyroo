# Presentation 3 Submission Package: Peyroo (پیرو)

**Academic Course:** Software Analysis and Design (SSAD) | Fall 1405  
**Milestone:** Presentation 3 — Final MVP, Deployment & Defense (**55 Points**)  
**Document Identifier:** `docs/assignment/PRESENTATION_3_SUBMISSION.md`  
**Status:** `[READY FOR P3 DEPLOYMENT & DEFENSE]`  
**Date:** Dey 1405 / December 2026

---

## 0. Official Submission Metadata

| Submission Item | Value |
|---|---|
| **Repository Link** | [https://github.com/Samael369/peyroo](https://github.com/Samael369/peyroo) |
| **Live Deployment URL** | *Add Render HTTPS URL (or custom domain) after deployment* |
| **Container Build** | Multi-stage non-root [Dockerfile](../../Dockerfile) serving `frontend/dist` + `/api/*` on a single origin |
| **Test Evidence** | `npm test` (Vitest): **6 test files passed, 24 tests passed** (`0` failed, `0` skipped) |
| **Build Evidence** | `backend`: `tsc` ✅ \| `frontend`: `tsc -b && vite build` ✅ |

---

## 1. Key Updates Since Presentation 2 (`v0.2.0-p2`)

1. **JWT Cookie Clarity (`peyroo_jwt` + `Max-Age=86400`):**
   - Renamed the authentication cookie from `peyroo_session` to `peyroo_jwt` (`HttpOnly`, `SameSite=Lax`, `Secure` in production) and added explicit `maxAge` of 24 hours (`Max-Age=86400`) matching the JWT expiration.
   - Hardened JWT signing and verification with explicit `algorithm: 'HS256'`, `issuer: 'peyroo-api'`, and `audience: 'peyroo-web'`.
2. **Production-Ready Mock Payment Gateway Flag:**
   - Replaced the hard-coded `NODE_ENV !== 'production'` guard on `/api/mock-gateway` with the explicit `ENABLE_MOCK_GATEWAY` environment flag (defaults to `true` in development/test and `false` in production unless explicitly set to `true`).
   - Enables the complete simulated payment + HMAC-SHA256 webhook verification flow on the public academic deployment without requiring live PSP/Enamad permits.
3. **Single-Origin Deployment & Containerization:**
   - Added [Dockerfile](../../Dockerfile) (multi-stage Node 22 build running as non-root `USER node` with `/api/health` healthcheck and SQL migrations bundled into `dist/infrastructure/db/migrations`) and [.dockerignore](../../.dockerignore).
   - Configured Express in `backend/src/app.ts` to serve built `frontend/dist` assets with SPA fallback, eliminating cross-origin CORS and `SameSite=Lax` cookie issues.
   - Updated Helmet CSP directives for Google Fonts, images, and inline styles.
4. **Deployment Hardening:**
   - Added `connectionTimeoutMillis: 10000` and `idleTimeoutMillis: 30000` to PostgreSQL connection pool (`backend/src/infrastructure/db/pool.ts`).
   - Added lightweight `X-Request-Id` correlation header middleware (`backend/src/app.ts`).
5. **Documentation Synchronization:**
   - Updated [DATABASE_DESIGN.md](../design/DATABASE_DESIGN.md) with migrations `002`–`005`.
   - Updated [API_DESIGN.md](../design/API_DESIGN.md) and [openapi.yaml](../design/openapi.yaml) with all post-baseline modules (`mentorApplication`, `wallet`, `notification`, `review`, account management, extended `admin`), `peyroo_jwt` cookie spec, and the real **5% platform commission** rate.

---

## 2. Implemented Architecture Summary

- **Architecture:** Modular Monolith (Node.js + Express + TypeScript) with **9 modules**: `identity`, `mentor`, `mentorApplication`, `slot`, `booking`, `payment`, `wallet`, `review`, `notification`.
- **Frontend:** React + Vite + TypeScript + Tailwind CSS (Persian RTL), served from Express on the same origin in production.
- **Database:** PostgreSQL (`001`–`005` migrations) with ACID transactions, `SELECT ... FOR UPDATE`, partial unique indexes, and `btree_gist` exclusion constraints for overlap-free mentor slots.
- **Redis:** 15-minute slot hold locks (`SET NX EX 900`), JWT logout revocation blacklist (`auth:revoked:<jti>`), rate limiting, and short-lived email/password tokens (Upstash Redis in production; `ioredis-mock` in local dev/test).
- **Commission Policy:** **5%** platform commission (`Math.round(sessionRate * 0.05)`) enforced in `backend/src/modules/booking/domain/policies.ts`.

---

## 3. Public Deployment Guide (Render + Neon + Upstash)

1. **Neon (PostgreSQL):** Create a database and copy `DATABASE_URL`.
2. **Upstash (Redis):** Create a Redis instance and copy `REDIS_URL` (`rediss://...`).
3. **Render (Web Service):** Connect the GitHub repository (Render detects the root `Dockerfile`).
4. **Set Environment Variables on Render:**
   - `NODE_ENV=production`
   - `DATABASE_URL=<neon-connection-string>`
   - `REDIS_URL=<upstash-rediss-url>`
   - `JWT_SECRET=<strong-random-secret-32+-chars>`
   - `WEBHOOK_SIGNING_SECRET=<strong-random-secret-32+-chars>`
   - `ALLOWED_ORIGINS=https://<your-render-url>` (update when attaching custom domain)
   - `ENABLE_MOCK_GATEWAY=true`
5. **Run Migrations & Seed:** Execute `node dist/infrastructure/db/migrate.js` and optionally seed demo data against Neon.
6. **Custom Domain (Optional, after live verification):** Add your domain in Render → **Custom Domains**, copy the provided DNS records to your domain registrar/CDN, wait for automatic HTTPS certificate issuance, and update `ALLOWED_ORIGINS`.

---

## 4. Final Defense Checklist

- [ ] Show live HTTPS site + `/api/health` returning `200 OK`.
- [ ] Log in as `mentee@peyroo.ir`, open DevTools → Application → Cookies, show `peyroo_jwt` with `HttpOnly`, `SameSite=Lax`, and 24h `Expires` date; optionally decode the `eyJ...` token on `jwt.io`.
- [ ] Complete a booking through `/mock-gateway/checkout`, confirm status `CONFIRMED`, revealed Jitsi `meetingUrl`, and 5% commission breakdown.
- [ ] Demonstrate overlap defense (`409 SLOT_COLLISION`), ownership/BOLA check (`403`), and logout revocation (`401 TOKEN_REVOKED`).
- [ ] Show `wallet`, `mentorApplication`, `notification`, `review`, and `admin` panels working end-to-end.
