# Automated Testing & Verification Report

All automated checks below were executed cleanly against local PostgreSQL, Docker Compose services, and LocalStack (`http://localhost:4566`) after final code edits.

## 1. Executed Test Summary

| Layer | Command | Result | Coverage Summary |
| --- | --- | --- | --- |
| **Frontend Lint** | `npm run lint:frontend` | **Passed** (`0` errors, `0` warnings) | ESLint flat config + React Hooks rules |
| **Frontend Unit/UI** | `npm run test:frontend` | **Passed** (`1/1` suite, `1/1` test) | App shell, React Router, TanStack Query, Health panel |
| **Frontend Prod Build** | `npm run build:frontend` | **Passed** (`1734` modules in `24.58s`) | Optimized Vite CSS/JS production bundle |
| **Backend Unit, Integration & Concurrency** | `npm run test:backend` | **Passed** (`10/10` suites, `36/36` tests in `91.44s`) | Minor-unit pricing, booking state machine, QR HMAC, auth/CSRF/lockout/RBAC, overlap scheduling, webhook HMAC/tamper/late-pay refunds, S3 PDF streaming, token reissue, commuter pass deductions, DynamoDB/SQS/SNS/OutboxRelay, and race tests |
| **Browser E2E (Playwright)** | `npx playwright test` | **Passed** (`3/3` tests in `11.1s`) | Live home search -> seat map -> passenger login -> row-locked checkout -> mock webhook payment -> digital ticket confirmation + pass plans + admin console |
| **Health & Containers** | `node scripts/health-check.js` & `docker compose ps` | **Passed** (`4/4` services Up & healthy) | LocalStack (`200`), Express API + PostgreSQL (`200`), Vite frontend (`200`) |

## 2. Concurrency & Race-Condition Verification (`doubleBookingAndRaces.test.js`)

1. **Seat Double-Booking Race**: 8 competing requests attempted to reserve the same `TripSeat` simultaneously via `POST /api/v1/bookings` -> **1 succeeded (`201 Created`)**, **7 failed (`409 SEAT_UNAVAILABLE`)**, PostgreSQL active lock count verified at `1`.
2. **Simultaneous Payment Webhooks**: 5 concurrent HMAC-signed `SUCCEEDED` webhook deliveries for the same payment -> **1 booking confirmation**, **1 issued ticket** (zero duplicate tickets).
3. **Concurrent Single-Use Ticket Scans**: 6 simultaneous `POST /api/v1/tickets/validate` scans -> **1 `VALID` (`200`)**, **5 `ALREADY_USED` (`409`)**.
4. **Concurrent Bus Pass Deductions**: 5 simultaneous scans on a 2-ride pass -> **2 accepted (`200`)**, **3 rejected (`409 PASS_NO_RIDES_REMAINING`)**, final `remainingRides = 0`.

## 3. Environment Checks & Unexecuted Items

- **Load Testing (`k6`)**: Load test script prepared in `tests/load/bus-pass-load-test.js` covering 10/50/100/500 VU profiles, **not executed** locally because the `k6` CLI binary is not installed (`K6_NOT_INSTALLED`). Install k6 (`winget install GrafanaLabs.k6`) to measure local p95 latency and throughput under load.
- **LocalStack Lambda Runtimes**: Lambda ZIP artifacts are built and uploaded, but LocalStack reports `State: Failed (Docker not available)` without `/var/run/docker.sock`. Verified end-to-end instead through `backend/src/jobs/localWorker.js` (`cloud-bus-pass-worker`) executing the handlers directly against SQS, SNS, S3, and DynamoDB.
- **Real AWS Deployment**: Intentionally skipped until explicit user approval and `-ConfirmRealAws`.
