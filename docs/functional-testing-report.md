# Functional Testing Report

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Branch:** `testing/pre-production-stabilization`  
**Date:** 2027-01-01  

---

## 1. Execution Summary

| Test Layer / Runner | Command | Total Executed | Passed | Failed | Scope Covered |
| --- | --- | --- | --- | --- | --- |
| **Backend Unit, Integration & Concurrency (Jest + Supertest)** | `npm run test:backend` | `56` tests (`12` suites) | **`56`** | `0` | Pricing, state machine, JWT/CSRF/lockout/RBAC, Chapa/mock HMAC webhooks, 100-request single-seat concurrency, S3 PDF streaming, QR reissue/validation, commuter passes, Outbox/SQS/SNS/DynamoDB, production guardrails |
| **Frontend Static Lint (ESLint)** | `npm run lint:frontend` | Full `src/` tree | **Pass (`0` errors)** | `0` | ES6+, React hooks order, JSX correctness |
| **Frontend Unit / Component (Vitest)** | `npx --workspace=frontend vitest run --pool=threads` | `1` suite (`1` test) | **`1`** | `0` | App shell, Router, TanStack Query, live health widget |
| **Frontend Production Bundle (Vite)** | `npm run build:frontend` | `3,156` modules | **Pass (`15.09s`)** | `0` | Chunk splitting, assets, font optimization |
| **Playwright E2E (Chromium / Edge Channel)** | `npx playwright test --reporter=list` | `12` specs | **`12`** | `0` | Public site, 12 responsive viewports (`320..1920`), Journeys 1–9 across all 4 roles |
| **Load & Contention Benchmarks (`k6`)** | `tests/load/*.js` (`grafana/k6:0.55.0`) | `3` profiles (`staged`, `stress`, `authenticated`) | `1` full pass / `2` single-node latency findings | `0` functional errors | `11,406` reads (`0%` fail), `16,455` stress reads (`0%` fail), `4,576` mixed auth/write reqs (`60` bookings + `40` `409` conflicts, `0` duplicates) |
| **Failure Recovery & Container Persistence** | Isolated Node recovery script + Compose restarts | `4` outage drills | **`4`** | `0` | Postgres restart, Backend/Worker restart, LocalStack outage + `outbox/retry`, on-demand PDF fallback |

---

## 2. Module-by-Module Functional Verification Matrix

| Module | Status | Evidence & Verification Scope | Limitations / Notes |
| --- | --- | --- | --- |
| **Public Website & Navigation** | **PASS** | `smoke.spec.js`, `redesign-verification.spec.js` (Home, Search, Routes, Passes, About, Contact, FAQ, Terms, Privacy, Auth pages, 404 recovery across 12 viewports `320px–1920px`) | Tested on Edge/Chromium channel; Firefox/WebKit binaries not installed locally (`NOT TESTED`). |
| **Authentication & RBAC (4 Roles)** | **PASS** | `auth.test.js` (`6/6`), `authSecurity.test.js` (`6/6`), E2E (`booking-and-dashboards`, `comprehensive-journeys` Journeys 5/7/9 & admin inspector provisioning): single-use verification, refresh rotation/reuse revocation, 5-attempt `423 Locked`, password reset, profile updates, suspension/reactivation | Email/SMS delivery uses disabled/mocked transport locally (`EMAIL_PROVIDER=disabled`); real SES requires AWS Staging. |
| **Bus Search & ETB / EAT Scheduling** | **PASS** | `adminEndpointsAndAnalytics.test.js`, `domainLogic.test.js`, Playwright UI: same-origin rejection (`400 SAME_ORIGIN_DESTINATION`), `Africa/Addis_Ababa` date/period filtering, price/time/bus filters, server-driven `ETB` fares | Fully verified locally. |
| **Seat Selection & 100-Request Locking** | **PASS** | `doubleBookingAndRaces.test.js` (`100` simultaneous booking requests -> `1` `201`, `99` `409`, `1` active lock; `models.test.js` partial unique constraint); E2E real-time polling + `ExchangeDialog` rescheduling (`booking-and-dashboards` & `comprehensive-journeys`) | Verified in local PostgreSQL; equal-fare/same-operator seat exchange supported; fare-difference exchanges explicitly unsupported cleanly. |
| **Payments & Refund Lifecycle** | **PASS** | `bookingAndPayment.test.js`, `chapa.test.js`, `comprehensive-journeys.spec.js`: mock HMAC webhook verification, duplicate webhook idempotency, amount tamper detection, late payment -> `REFUND_PENDING`, passenger request -> admin approve/complete -> passenger notification | Real Chapa live checkout/webhooks intentionally **not** triggered against financial endpoints; Chapa verified via unit mocks only (`PARTIALLY VERIFIED` for live Chapa). |
| **Digital Tickets & QR Security** | **PASS** | `ticketsPassesAndAws.test.js`, `comprehensive-journeys.spec.js`: PDFKit + QR generation, `qrTokenHash`/`tokenId` scrubbed from all JSON APIs (`BG-014`), S3 presigned URL + direct `%PDF` stream, reissue invalidates previous QR, duplicate scan blocked (`409`) | S3 verified against LocalStack Pro; real AWS S3 bucket policy verification pending Staging. |
| **Digital Bus Passes** | **PASS** | `ticketsPassesAndAws.test.js`, `booking-and-dashboards.spec.js`, `comprehensive-journeys.spec.js`: `Daily`, `Weekly`, `Monthly`, `Multi-Ride`, `Route-Specific` plans; pending/fail/retry -> webhook -> `ON_FIRST_USE` activation -> inspector validation -> ride deduction + idempotency -> renewal | Multi-pass types verified at API + UI checkout/inspector scan level. |
| **Passenger Dashboard** | **PASS** | `redesign-verification.spec.js`, `comprehensive-journeys.spec.js`: Overview, My Bookings (`COMPLETED` filter fix verified), My Tickets, My Passes, Payments, Refunds, Notifications, Support replies, Profile/Password | Fully verified locally. |
| **Operator Dashboard & Fleet** | **PASS** | `bookingAndPayment.test.js`, `adminEndpointsAndAnalytics.test.js`, `comprehensive-journeys.spec.js`: Bus registration, seat layout, schedule overlap guard, maintenance lock guard, fare versioning, trip scheduling/cancellation, manifest CSV export | File upload (`uploads/assets`) verified at API validation level & LocalStack S3; UI upload inspected visually & via code. |
| **Inspector Dashboard & Scanner** | **PASS** | `ticketsPassesAndAws.test.js`, `doubleBookingAndRaces.test.js`, `booking-and-dashboards.spec.js`, `comprehensive-journeys.spec.js`: Assigned trips, manual QR/pass reference validation, boarding approval, duplicate scan rejection, scan history, profile/password update | Camera live hardware video stream **NOT TESTED** in headless CI (fallback manual input & scanner UI tested; physical camera hardware unavailable in headless Playwright). |
| **Administrator Dashboard & Monitoring** | **PASS** | `adminEndpointsAndAnalytics.test.js`, `comprehensive-journeys.spec.js`, `redesign-verification.spec.js`: Live stats, user/operator/inspector creation, suspension/activation, refunds, support inbox, audit logs, outbox retry, reports export, system monitoring panel | Verified against LocalStack + Compose Postgres. |
| **Responsive Layout & LAN Proxy** | **PASS** | `redesign-verification.spec.js` across `12` widths (`320, 360, 375, 390, 414, 430, 480, 768, 1024, 1280, 1440, 1920`); LAN HTTP tests over `http://10.232.100.35:5173` (`200 OK`, `/api/v1/health` `200`, `POST /auth/login` proxied through Vite) | Tested on Chromium/Edge only; Firefox & WebKit `NOT TESTED` (not installed locally). |
| **Performance & Reliability** | **PASS (Reads/Recovery)** / **PARTIALLY VERIFIED (Single-Node 500 VU)** | `k6` Staged (`236.35ms` P95, `0%` fail), Stress (`0%` fail, `3.99s` P95 single-node saturation), Mixed Auth (`60` won / `40` `409` conflicts, `0.05%` error), Outage Recovery (`docker stop/start` LocalStack & Postgres) | Single-node bottleneck at >=250 VUs documented cleanly for multi-instance ASG testing in AWS Staging. |

---

## 3. All 10 End-to-End Business Journeys Mapping

| Journey | Automation Location | Result |
| --- | --- | --- |
| **J1: Register -> Search -> Select Seat -> Checkout -> Mock Payment -> Ticket PDF** | `tests/e2e/booking-and-dashboards.spec.js:4` + live multi-tab seat hold polling | **PASS** |
| **J2: Passenger Pass Purchase -> Pay -> Activate -> Inspector Validation -> Ride History** | `booking-and-dashboards.spec.js:90` + `comprehensive-journeys.spec.js:203` | **PASS** |
| **J3: Operator Register Bus -> Schedule Trip -> Manifest Check** | `comprehensive-journeys.spec.js:203` | **PASS** |
| **J4: Inspector Scans Ticket -> Boarding Approved -> Duplicate Replay Rejected** | `comprehensive-journeys.spec.js:17` | **PASS** |
| **J5: Passenger Requests Refund -> Admin Approves -> Mock Refund Completes -> Notification** | `comprehensive-journeys.spec.js:102` | **PASS** |
| **J6: Operator Cancels Trip -> Bookings/Tickets Updated (`CANCELLED`)** | `comprehensive-journeys.spec.js:203` & `bookingAndPayment.test.js` | **PASS** |
| **J7: Passenger Submits Support Request -> Admin Replies -> Passenger Reads -> Resolved** | `comprehensive-journeys.spec.js:102` | **PASS** |
| **J8: Passenger Exchanges Seat (`ExchangeDialog`) -> Old QR Invalidated -> New QR Validated** | `comprehensive-journeys.spec.js:17` | **PASS** |
| **J9: Admin Suspends User -> Blocked Login -> Reactivates User -> Access Restored** | `comprehensive-journeys.spec.js:102` | **PASS** |
| **J10: 100 Competing Requests on Same Seat -> Exactly 1 Winner, 99 Conflicts** | `backend/tests/concurrency/doubleBookingAndRaces.test.js:163` (`1` winner, `99` `409`, `1` active lock) | **PASS** |
