# Pre-Deployment Architecture & Code Quality Audit

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Repository:** `https://github.com/Yerosan-Girma/cloud-bus-pass-system`  
**Audit Branch:** `testing/pre-production-stabilization`  
**Date:** 2027-01-01  

---

## 1. Executive Summary & Architectural Conformance

BusGo Cloud preserves its modular **MVC + Service + Repository** monorepo layout across:
- **Frontend (`frontend/src/`):** React 18 ES6+, Vite 6, Tailwind CSS, React Router, Axios (`withCredentials` + token refresh + CSRF double-submit header), TanStack Query, React Hook Form, Radix UI primitives, Motion for React, Recharts, Sonner, React DayPicker, and QR code/scanner components across 6 role-separated layouts (`PublicLayout`, `AuthLayout`, `PassengerLayout`, `OperatorLayout`, `InspectorLayout`, `AdminLayout`).
- **Backend (`backend/src/`):** Node.js 22, Express.js (`app.js` isolated from `server.js` EC2/Docker entrypoint and `lambda.js` serverless adapter), Sequelize ORM + PostgreSQL (`Ticket` database, 26 models, 82 indexes, 114 constraints), JWT + SHA-256 refresh session rotation, Joi validation, PDFKit, QRCode HMAC signing, and AWS SDK v3 integrations.
- **Background Workers & Lambdas (`lambdas/`, `backend/src/jobs/`, `backend/src/events/`):** Transactional outbox relay + SQS consumers powering PDF ticket/receipt generation, notification dispatch, and booking hold expiration.
- **Infrastructure & CI/CD (`infrastructure/`, `docker-compose*.yml`, `.github/workflows/ci.yml`):** Multi-stage Dockerfiles (`backend/Dockerfile`, `frontend/Dockerfile`, `lambdas/Dockerfile`), CloudFormation ALB/ASG/API Gateway stack (`infrastructure/aws/scale.yml`), and AWS CLI provisioning/cleanup scripts gated behind `-ConfirmRealAws`.

---

## 2. Database & Integrity Audit (PostgreSQL)

Inspected active PostgreSQL container (`postgres:16-alpine` on host port `5433`) and schema constraints:
- **Models & Constraints:** Verified **26 Sequelize models**, **82 indexes**, and **114 constraints** cleanly applied via `sequelize-cli db:migrate` + 3 baseline seeders.
- **Concurrency & Double-Booking Safeguards:** Partial unique index `booking_seats_active_trip_seat_uq` on `(trip_seat_id) WHERE is_active_lock = true`, deterministic `ORDER BY id ASC` `FOR UPDATE` row locking in `booking.service.js`, lazy expiration release, and conditional seat updates verified under a 100-request burst (`1` created, `99` `409 SEAT_UNAVAILABLE`, zero negative availability).
- **Financial Precision:** All fares, discounts, service fees, payments, and refunds execute strictly in integer `BIGINT *_minor` ETB units calculated exclusively inside `PricingService` from `fare_versions`, snapshotted into immutable `bookings.fare_snapshot`.
- **Database Migrations Added During Audit:** `0` schema migrations required (data integrity guards cleanly upheld at SQL + ORM level).

---

## 3. Security & Configuration Review

| Security Domain | Finding / Status | Verification Method |
| --- | --- | --- |
| **Credential & Seed Hygiene** | Clean — no demo buttons, no hardcoded admin password in UI/repo; Admin credentials loaded strictly from `.env` (`ADMIN_EMAIL`, `ADMIN_PASSWORD` >=10 chars). | Source inspection + `ci.yml` synthetic CI env + `environment.js` tests |
| **Production Startup Guardrails (`BG-003`)** | **Hardened & Verified** — `NODE_ENV=production` rejects `mock` payment provider, missing Chapa secrets, LocalStack `AWS_ENDPOINT_URL`, `'test'` AWS creds, and `'local_password'` URIs. | Subprocess execution checks in `domainLogic.test.js` |
| **Secret Field Exclusion (`BG-014`)** | **Fixed & Verified** — `User` `defaultScope` excludes `passwordHash`/`passwordResetTokenHash`/`verificationHash`; added `Ticket.prototype.toJSON` & `BusPass.prototype.toJSON` plus repository exclusions so `qrTokenHash` & `tokenId` never leak in `/bookings/*`, `/tickets/*`, or `/passes/*` responses. | Integration assertions across `/admin/*`, `/tickets/me`, `/bookings/:id`, `/passes/purchase` |
| **Authentication, CSRF & Rate Limits (`BG-002`)** | Verified bcrypt password hashing, JWT access/refresh secret separation, refresh-token reuse family revocation, 5-attempt `423 Locked` account lockout, `trust proxy` IP attribution, and multi-origin `CORS_ORIGINS` verification. | `auth.test.js`, `authSecurity.test.js` |
| **Dependencies (`npm audit --omit=dev`)** | **`0` Critical, `0` High, `2` Moderate** (`uuid <11.1.1` transitive inside `sequelize` v6, `GHSA-w5hq-g745-h8pq`; remediation requires breaking Sequelize v3 downgrade per audit tree, monitored without `--force`). | Executed `npm audit --omit=dev` on final lockfile |
| **Private Storage & Log Redaction** | Private S3 ticket bucket + short-lived (`300s`) presigned download URLs; Winston `redactFormat` masks `password`, `authorization`, `token`, `cookie` while keeping logform symbols intact. | `authSecurity.test.js`, `ticketsPassesAndAws.test.js` |

---

## 4. Build, Container & Environment Readiness

- **Docker Compose (`docker-compose.yml`):** Verified `postgres`, `backend`, `worker`, `frontend` start cleanly, pass health checks, persist PostgreSQL volumes across container restarts, and proxy LAN frontend calls via `/api/v1` (`BG-013`).
- **Docker Production Builds & Context (`BG-010`):** Rebuilt `backend/Dockerfile --target prod`, `frontend/Dockerfile --target prod`, and `lambdas/Dockerfile`; verified runtime container includes `/app/backend/src/docs/openapi.json` and excludes root `/app/docs`, `/app/tests`, `.env*`, and `infrastructure/`.
- **Express/ALB Socket Alignment (`BG-015`):** Configured `keepAliveTimeout = 65000` and `headersTimeout = 66000` in [`backend/src/server.js`](../backend/src/server.js) to prevent AWS ALB idle connection reset `502`s.

---

## 5. Modified Repository Files Summary

- **Backend:** `backend/src/app.js`, `backend/src/server.js`, `backend/src/config/environment.js`, `backend/src/config/aws.js`, `backend/src/middleware/csrf.js`, `backend/src/middleware/requestLogger.js`, `backend/src/models/ticket.model.js`, `backend/src/models/busPass.model.js`, `backend/src/repositories/booking.repository.js`, `backend/src/repositories/payment.repository.js`, `backend/src/repositories/trip.repository.js`, `backend/src/services/trip/trip.service.js`, `lambdas/notification-worker/index.js`
- **Frontend:** `frontend/src/utils/formatCurrency.js`, `frontend/src/utils/transitHelpers.js`, `frontend/src/pages/passenger/PassengerPages.jsx`, `frontend/src/pages/public/BookingCheckoutPage.jsx`, `frontend/src/pages/public/PaymentStatusPage.jsx`, `frontend/src/pages/operator/OperatorPages.jsx`, `frontend/src/pages/admin/AdminPages.jsx`
- **DevOps / Infra / CI:** `.dockerignore`, `docker-compose.yml`, `.env.docker.example`, `backend/Dockerfile`, `frontend/Dockerfile`, `.github/workflows/ci.yml`, `scripts/provision-local-aws.js`, `scripts/setup-local.ps1`, `infrastructure/aws/provision-aws.ps1`
- **Tests:** `backend/tests/unit/domainLogic.test.js`, `backend/tests/integration/adminEndpointsAndAnalytics.test.js`, `backend/tests/integration/ticketsPassesAndAws.test.js`, `tests/e2e/redesign-verification.spec.js`, `tests/e2e/booking-and-dashboards.spec.js`, `tests/e2e/comprehensive-journeys.spec.js`, `tests/load/bus-pass-load-test.js`, `tests/load/authenticated-flows-load.js`
- **Documentation (Deliverables):** `docs/pre-deployment-audit.md`, `docs/functional-testing-report.md`, `docs/bug-fix-report.md`, `docs/performance-testing-report.md`, `docs/aws-integration-testing.md`, `docs/production-readiness-checklist.md`
