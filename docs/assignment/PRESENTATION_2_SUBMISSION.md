# Presentation 2 Submission Package: Peyroo (پیرو)

**Academic Course:** Software Analysis and Design (SSAD) | Fall 1405  
**Milestone:** Presentation 2 — Development Progress Review (**25 Points**)  
**Document Identifier:** `docs/assignment/PRESENTATION_2_SUBMISSION.md`  
**Status:** `[READY FOR P2 REVIEW]`  
**Date:** Azar 1405 / December 2026  

---

## 1. Presentation 2 Scope & Rubric Alignment (25 Points)

| Grading Criterion | Weight | Implemented Evidence in Repository |
|---|---:|---|
| **Working Product & Integration** | **10 pts** | Full vertical slice (Modules 1–6) connecting React + Vite Persian RTL UI (`frontend/`) $\to$ Express REST API (`backend/`) $\to$ PostgreSQL 17 + Redis (`ioredis` / `ioredis-mock`): Mentor Discovery, Mentor Activation, Slot Publishing, 15-min Held Booking + Structured Agenda, Mock Payment Gateway with signed HMAC-SHA256 webhook, Confirmed Session, and Policy-based Cancellation. |
| **Authentication & Authorization** | **8 pts** | `bcrypt` password hashing, JWT in `HttpOnly; SameSite=Lax` cookie (`peyroo_session`), Redis `auth:revoked:<jti>` logout blacklist, real-time DB `status == 'SUSPENDED'` check (`403`), CSRF `X-Requested-With` + `Origin` guard, `requireMentor` capability guard, BOLA ownership checks (`403`), self-booking prevention (`403`), and strict `meetingUrl` masking unless `CONFIRMED` (`NFR-005`). |
| **Tests, Progress & Understanding** | **7 pts** | Automated Vitest + Supertest suite (`backend/tests/unit/` and `backend/tests/integration/`) testing positive paths, concurrency races (`409`), negative auth/BOLA (`401`/`403`), HMAC verification (`401`/`200`), webhook idempotency, Policy Option A late-payment refunds (`400`), plus `ADR-007` and P3 roadmap below. |

---

## 2. Implemented Modules & Architecture Verification

- **Module 1 & 2 (`identity`):** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/users/me`, `PATCH /api/users/me/active-mode`.
- **Module 2 & 3 (`mentor`):** `POST /api/users/me/mentor-profile`, `PUT /api/users/me/mentor-profile`, `GET /api/mentors`, `GET /api/mentors/:mentorId`.
- **Module 4 (`slot`):** `POST /api/slots` (protected by PostgreSQL `btree_gist` exclusion constraint `no_overlapping_slots_per_mentor`), `GET /api/slots/my-slots`, `DELETE /api/slots/:slotId`.
- **Module 5 (`booking`):** `POST /api/bookings` (Redis `SET NX EX 900` hold + PostgreSQL `SELECT ... FOR UPDATE` + `uq_active_booking_per_slot` + 10% commission + agenda), `GET /api/bookings/my-sessions`, `GET /api/bookings/:bookingId`, `POST /api/bookings/:bookingId/cancel` (24-hour refund policy + linked `CANCELLATION_REFUND` ledger row).
- **Module 6 (`payment`):** `POST /api/payments/callback` (raw-body `crypto.timingSafeEqual` HMAC-SHA256 verification, `idempotencyKey` replay safety, Policy Option A late-payment refund), plus `/api/mock-gateway/checkout/:bookingId` and `/api/mock-gateway/simulate`.

---

## 3. 7-Minute Live Demo Script

1. **Setup & Health (0:30):** Start backend (`http://localhost:4000`) and frontend (`http://localhost:5173`). Show seeded Persian mentors on `/`.
2. **Auth & Session Persistence (1:00):** Register or log in as `mentee@peyroo.ir` (`Password123!`), inspect `HttpOnly` cookie `peyroo_session`, and press `F5` to prove session persistence via `GET /api/users/me`.
3. **Mentor Capability & Overlap Defense (1:30):** Activate mentor profile on `/become-mentor` (or log in as `sara@peyroo.ir`), switch to Mentor Mode, publish a 45-min slot, then attempt an overlapping slot to demonstrate PostgreSQL GiST `409 SLOT_COLLISION`.
4. **Backend-Enforced Ownership & Self-Booking Rejection (1:00):** Show that attempting to book own slot returns `403 SELF_BOOKING_FORBIDDEN`, and public catalog/pending bookings hide `meetingUrl`.
5. **15-Min Hold & Mock Payment Gateway (2:00):** Log in as `mentee@peyroo.ir`, select an open slot, submit the structured agenda, observe the 15:00 hold countdown on `/mock-gateway/checkout`, click **"پرداخت موفق (شبیه‌سازی)"**, and verify redirect to `/dashboard` with status `CONFIRMED` and revealed `meetingUrl`.
6. **Cancellation Policy & Logout Revocation (1:00):** Cancel a confirmed session $\ge 24$h ahead to show `CANCELLED_REFUNDED` + slot reopening, then log out and show Redis JWT revocation rejects subsequent protected requests with `401`.

---

## 4. Automated Test Coverage Summary

- **Unit Tests (`backend/tests/unit/domainPolicies.test.ts`):** 10% commission calculation, 24h mentee cancellation refund vs no-refund, mentor cancellation refund, terminal-state rejection.
- **Integration Tests (`backend/tests/integration/`):**
  - `auth.test.ts`: Registration, duplicate email `409`, `HttpOnly; SameSite=Lax` cookie, Redis logout revocation (`401 TOKEN_REVOKED`), real-time `SUSPENDED` enforcement (`403`), missing CSRF header (`403`), and unauthorized `MENTOR` mode switch (`403`).
  - `mentorAndSlots.test.ts`: Capability guard (`403`), GiST slot overlap (`409 SLOT_COLLISION`), public `meetingUrl` masking, and cross-mentor BOLA delete rejection (`403 OWNERSHIP_VIOLATION`).
  - `bookingAndPayment.test.ts`: Self-booking (`403`), <2h notice (`422`), parallel `Promise.all` double-booking race (`201` + `409`), third-party booking read rejection (`403`), invalid HMAC (`401`), valid HMAC (`200` + revealed `meetingUrl`), webhook idempotency (`200`), Policy Option A late-payment refund (`400` + `COMPLETED` + `CANCELLATION_REFUND`), and $\ge 24$h refund cancellation.

---

## 5. Team Member Contribution Note

- **Mostafa Sadidi (Backend & Architecture Lead):** Modular Monolith backend (`backend/`), PostgreSQL schema migrations & locking (`SELECT FOR UPDATE`, `btree_gist`), Redis slot hold & JWT revocation (`ADR-007`), Mock Payment Gateway HMAC webhook pipeline, and Vitest/Supertest integration test suite.
- **Alireza Abasi (Frontend & UI/UX Lead):** Design tokens alignment (`#F2E8DA` / `#3B2418` / `#8EC5FF`), Persian RTL React + Vite application (`frontend/`) connecting Discovery, Auth, Mentor Profile, Slot Management, Booking Agenda, Mock Gateway Checkout, and Dual-Mode Dashboard.

---

## 6. Roadmap to Presentation 3 (Final MVP & Defense — 55 Points)

1. **Module 7 (`reviews`):** `POST /api/reviews` for `COMPLETED` bookings + transactional recalculation of mentor `average_rating` and `total_reviews_count`.
2. **Module 8 (`admin`):** `PATCH /api/admin/users/:userId/status`, `GET /api/admin/financial-ledger`, `GET /api/admin/bookings` + Admin Dashboard UI.
3. **Background Scheduler (ADR-004):** 60-second `pg_try_advisory_xact_lock` interval runner for automatic `COMPLETED` transitions.
4. **Cloud HTTPS Deployment:** Production `Dockerfile` + single-origin static build deployed to Render + Neon PostgreSQL + Upstash Redis over TLS.
