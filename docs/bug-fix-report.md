# Bug Fix Report & Regression Verification Log

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Audit Branch:** `testing/pre-production-stabilization`  
**Date:** 2027-01-01  

All issues discovered during the pre-production codebase, API, cloud integration, security, concurrency, responsiveness, and failure-recovery audits are catalogued below by severity (`P0` Critical -> `P3` Low).

---

### Summary by Priority
- **P0 — Critical:** `0` unresolved (existing row-locking & webhook idempotency verified under 100-request burst).
- **P1 — High:** `6` found, `6` fixed & retested (`BG-001`, `BG-002`, `BG-003`, `BG-005`, `BG-008`, `BG-014`).
- **P2 — Medium:** `9` found, `9` fixed & retested (`BG-004`, `BG-006`, `BG-007`, `BG-009`, `BG-010`, `BG-011`, `BG-012`, `BG-013`, `BG-015`).
- **P3 — Low:** `0` open visual blockers (`12/12` viewports checked across Chromium/Edge).

---

### Detailed Defect Records

#### `BG-001`
- **Severity:** P1 — High
- **Affected page:** Admin Monitoring (`/admin/monitoring`), Admin Overview (`/admin`)
- **Affected role:** `ADMIN`
- **Affected file:** [`backend/src/config/aws.js`](../backend/src/config/aws.js), [`backend/src/config/environment.js`](../backend/src/config/environment.js)
- **Description:** AWS SQS Dead-Letter Queue names (`sqsBookingDlqName`, `sqsNotificationDlqName`) were omitted from `aws.js` and `environment.js`.
- **Reproduction steps:** Sign in as `ADMIN`, call `GET /api/v1/admin/dashboard`, and inspect `systemHealth.sqs` DLQ queue depth resolution.
- **Expected behavior:** Both booking DLQ and notification DLQ queue names resolve dynamically so SQS attributes (`ApproximateNumberOfMessages`) reflect real DLQ depth.
- **Actual behavior:** DLQ queue name lookups resolved `undefined`, skipping/failing real DLQ backlog polling.
- **Root cause:** Environment loader only mapped primary queues without reading `AWS_SQS_BOOKING_DLQ_NAME` and `AWS_SQS_NOTIFICATION_DLQ_NAME`.
- **Implemented fix:** Exposed `sqsBookingDlqName` and `sqsNotificationDlqName` in `environment.js` and `aws.js` with consistent naming defaults.
- **Regression test:** `backend/tests/integration/adminEndpointsAndAnalytics.test.js` (`GET /admin/dashboard` DLQ metric verification).
- **Retest result:** **PASS** (`56/56` Jest suite passed).

#### `BG-002`
- **Severity:** P1 — High
- **Affected page:** Authentication refresh/logout endpoints and rate-limited public routes behind reverse proxies
- **Affected role:** All (`PASSENGER`, `OPERATOR`, `INSPECTOR`, `ADMIN`)
- **Affected file:** [`backend/src/app.js`](../backend/src/app.js), [`backend/src/middleware/csrf.js`](../backend/src/middleware/csrf.js), [`backend/src/config/environment.js`](../backend/src/config/environment.js)
- **Description:** Express lacked `trust proxy` for ALB/Nginx forwarding headers, and CSRF/CORS Origin checks matched only a single `FRONTEND_URL` string rather than allowing configured multi-origin deployments (`CORS_ORIGINS`).
- **Reproduction steps:** Forward requests through Nginx/proxy with `X-Forwarded-For` or send valid session refresh requests from an alternate allowed origin in `CORS_ORIGINS`.
- **Expected behavior:** Client IP resolves accurately via `X-Forwarded-For` (`trust proxy`), and any listed origin in `CORS_ORIGINS` is allowed for CORS and CSRF validation.
- **Actual behavior:** Rate limiters collapsed proxy traffic onto a single proxy IP, and legitimate `CORS_ORIGINS` origins failed CORS/CSRF checks.
- **Root cause:** Missing `app.set('trust proxy', 1)` and single-origin equality against `env.frontendUrl`.
- **Implemented fix:** Enabled `app.set('trust proxy', 1)` in `app.js`; parsed `CORS_ORIGINS` list into `env.corsOrigins` in `environment.js` and enforced `env.corsOrigins.includes(origin)` in both `app.js` and `csrf.js`.
- **Regression test:** `backend/tests/integration/auth.test.js` & Playwright E2E multi-port runs.
- **Retest result:** **PASS**.

#### `BG-003`
- **Severity:** P1 — High
- **Affected page:** Production backend startup / server boot (`server.js` / `lambda.js`)
- **Affected role:** System / DevOps (`ADMIN` infrastructure)
- **Affected file:** [`backend/src/config/environment.js`](../backend/src/config/environment.js)
- **Description:** Production config allowed unsafe development defaults or insufficient validation on boot if misconfigured.
- **Reproduction steps:** Launch Node with `NODE_ENV=production` combined with `PAYMENT_PROVIDER=mock`, missing Chapa secrets, LocalStack `AWS_ENDPOINT_URL`, dummy `test` AWS keys, or `local_password` DB URIs.
- **Expected behavior:** Process throws a fatal startup error immediately refusing to boot with insecure dev/mock settings in production.
- **Actual behavior:** Incomplete startup assertions risked running production with LocalStack or mock flags.
- **Root cause:** Partial environment validation rules.
- **Implemented fix:** Hardened fail-fast production guardrails in `environment.js` blocking `mock` payment provider, missing Chapa secrets in Chapa mode, `AWS_ENDPOINT_URL` in production, `test` AWS keys, `local_password` URIs, and `<10`-char dev `ADMIN_PASSWORD`.
- **Regression test:** `backend/tests/unit/domainLogic.test.js` subprocess production-guardrail test cases.
- **Retest result:** **PASS** (`domainLogic.test.js` passed).

#### `BG-004`
- **Severity:** P2 — Medium
- **Affected page:** Backend audit logs, outbox dispatch, and DynamoDB trace correlation
- **Affected role:** All / `ADMIN` Audit Logs (`/admin/audit-logs`)
- **Affected file:** [`backend/src/middleware/requestLogger.js`](../backend/src/middleware/requestLogger.js)
- **Description:** Controllers read `req.correlationId` while `requestLogger.js` only populated `req.requestId`.
- **Reproduction steps:** Trigger booking creation or admin actions and inspect `AuditLog.correlationId`.
- **Expected behavior:** `AuditLog` and outbox payloads record the HTTP request correlation ID.
- **Actual behavior:** `req.correlationId` evaluated `undefined` in controller actor context builders.
- **Root cause:** Property name mismatch between middleware (`req.requestId`) and controller helper (`req.correlationId`).
- **Implemented fix:** Assigned both `req.requestId = requestId` and `req.correlationId = requestId` in `requestLogger.js`.
- **Regression test:** Exercised across `adminEndpointsAndAnalytics.test.js` and `auth.test.js`.
- **Retest result:** **PASS**.

#### `BG-005`
- **Severity:** P1 — High
- **Affected page:** Trip Search (`/search`), Route search API (`GET /api/v1/trips`), Time/Period filters
- **Affected role:** `PASSENGER`, Public Visitors
- **Affected file:** [`backend/src/repositories/trip.repository.js`](../backend/src/repositories/trip.repository.js), [`backend/src/services/trip/trip.service.js`](../backend/src/services/trip/trip.service.js), [`frontend/src/utils/formatCurrency.js`](../frontend/src/utils/formatCurrency.js), [`frontend/src/utils/transitHelpers.js`](../frontend/src/utils/transitHelpers.js)
- **Description:** Searching with identical `origin` and `destination` was permitted by the API, and date/period boundaries were calculated using UTC/browser-local timezones instead of Ethiopian time (`Africa/Addis_Ababa`, `UTC+03:00`).
- **Reproduction steps:** Search `GET /api/v1/trips?origin=Addis Ababa&destination=Addis Ababa` or search trips near `21:00–23:59 UTC` (`00:00–02:59 EAT`).
- **Expected behavior:** Identical origin/destination returns `400 SAME_ORIGIN_DESTINATION`; travel dates and morning/afternoon/evening filters align cleanly with `Africa/Addis_Ababa`.
- **Actual behavior:** Identical city pairs returned empty/misleading success responses, and late-evening UTC departures drifted to the next day or wrong period.
- **Root cause:** Missing same-origin domain check in `trip.service.js` and naive UTC date bounds in `trip.repository.js` / `transitHelpers.js`.
- **Implemented fix:** Rejected identical normalized origin/destination cities with `400 SAME_ORIGIN_DESTINATION`; standardized `Africa/Addis_Ababa` (`+03:00`) day-range queries and `TRANSIT_TIME_ZONE` / `formatAddisDateKey` formatting across backend and frontend.
- **Regression test:** `backend/tests/unit/domainLogic.test.js` (`TripService`) and `backend/tests/integration/adminEndpointsAndAnalytics.test.js` (`GET /api/v1/trips` tests).
- **Retest result:** **PASS**.

#### `BG-006`
- **Severity:** P2 — Medium
- **Affected page:** My Bookings (`/passenger/bookings`), Profile & Security (`/passenger/profile`)
- **Affected role:** `PASSENGER`
- **Affected file:** [`frontend/src/pages/passenger/PassengerPages.jsx`](../frontend/src/pages/passenger/PassengerPages.jsx)
- **Description:** Passenger bookings lacked a `COMPLETED` status filter pill, filtered dates via browser-local timezone instead of `Africa/Addis_Ababa`, and marked the optional phone input `required` on Profile Settings.
- **Reproduction steps:** Open `/passenger/bookings` to filter completed trips, or try clearing/saving profile edits without an optional phone number on `/passenger/profile`.
- **Expected behavior:** `COMPLETED` filter pill shows completed bookings; date filters match `Africa/Addis_Ababa`; profile form submits when optional phone is empty.
- **Actual behavior:** `COMPLETED` filter option was absent, and browser HTML validation blocked saving profile name changes if phone was blank.
- **Root cause:** Missing enum filter pill, local `Date` formatting, and stray `required` attribute.
- **Implemented fix:** Added `COMPLETED` filter option, switched date comparison to `formatAddisDateKey`, and removed `required` from optional phone field.
- **Regression test:** Frontend lint (`eslint src`), Vite build, and Playwright `redesign-verification.spec.js` & `comprehensive-journeys.spec.js`.
- **Retest result:** **PASS**.

#### `BG-007`
- **Severity:** P2 — Medium
- **Affected page:** Payment Status (`/payment/status`), Booking Checkout (`/checkout`), Admin Bus Passes (`/admin/passes`)
- **Affected role:** `PASSENGER`, `ADMIN`
- **Affected file:** [`frontend/src/pages/public/PaymentStatusPage.jsx`](../frontend/src/pages/public/PaymentStatusPage.jsx), [`frontend/src/pages/public/BookingCheckoutPage.jsx`](../frontend/src/pages/public/BookingCheckoutPage.jsx), [`frontend/src/pages/admin/AdminPages.jsx`](../frontend/src/pages/admin/AdminPages.jsx)
- **Description:** Multiple frontend correctness defects: (a) PDF Blob object URLs in `PaymentStatusPage` were never revoked (`URL.revokeObjectURL`), (b) `BookingCheckoutPage` multi-seat traveler fields lacked `minLength` inline validation messages, (c) `AdminPassesPage` rendered `p.validUntil` instead of `p.expiresAt`, and `AdminPages.jsx` had an inline mid-file import and hook ordering issue.
- **Reproduction steps:** Open `/admin/passes` (expires column showed blank/`-`), submit short traveler names on multi-seat checkout, or download receipt/ticket PDFs repeatedly.
- **Expected behavior:** Object URLs release cleanly; multi-seat traveler names show clear inline validation; Admin Passes displays actual `expiresAt` timestamps cleanly with valid hook order.
- **Actual behavior:** `p.validUntil` displayed missing values and `eslint-plugin-react-hooks` risked conditional/out-of-order hook issues.
- **Root cause:** Mismatched property name (`validUntil` vs `expiresAt`), missing `revokeObjectURL`, and inline component helpers.
- **Implemented fix:** Fixed `p.expiresAt`, added `setTimeout(() => URL.revokeObjectURL(url), 60_000)`, added per-traveler `minLength` inline validation errors, and moved `noticeClient` import cleanly to module top with valid hook placement.
- **Regression test:** `npm run lint:frontend` (`0` errors), `npm run build:frontend`, and Playwright E2E tests.
- **Retest result:** **PASS**.

#### `BG-008`
- **Severity:** P1 — High
- **Affected page:** AWS Infrastructure / DynamoDB Table (`bus-pass-events-*`)
- **Affected role:** `ADMIN` / Background Workers
- **Affected file:** [`scripts/provision-local-aws.js`](../scripts/provision-local-aws.js), [`infrastructure/aws/provision-aws.ps1`](../infrastructure/aws/provision-aws.ps1)
- **Description:** DynamoDB table creation did not enable Time-To-Live (TTL) on `ttlEpoch`, so historical event and deduplication items would never expire automatically.
- **Reproduction steps:** Provision LocalStack (`node scripts/provision-local-aws.js`) and run `aws dynamodb describe-time-to-live --table-name bus-pass-events-local`.
- **Expected behavior:** `TimeToLiveStatus` is `ENABLED` on `AttributeName: ttlEpoch`.
- **Actual behavior:** `TimeToLiveStatus` reported `DISABLED`.
- **Root cause:** `UpdateTimeToLiveCommand` / `aws dynamodb update-time-to-live` call was omitted during provisioning.
- **Implemented fix:** Added idempotent `UpdateTimeToLiveCommand` in `provision-local-aws.js` and `aws dynamodb update-time-to-live --time-to-live-specification "Enabled=true,AttributeName=ttlEpoch"` in `provision-aws.ps1`.
- **Regression test:** Live `aws --endpoint-url=http://localhost:4566 dynamodb describe-time-to-live` verification.
- **Retest result:** **PASS** (`TimeToLiveStatus: "ENABLED"`, `AttributeName: "ttlEpoch"`).

#### `BG-009`
- **Severity:** P2 — Medium
- **Affected page:** Operator Trips Calendar & Revenue/Manifest CSV Exports (`/operator/trips`, `/operator/reports`, `/operator/manifests`)
- **Affected role:** `OPERATOR`
- **Affected file:** [`frontend/src/pages/operator/OperatorPages.jsx`](../frontend/src/pages/operator/OperatorPages.jsx)
- **Description:** Calendar date grouping used UTC offsets instead of Addis Ababa date keys, and CSV export helpers did not escape embedded double-quotes (`""`).
- **Reproduction steps:** Export CSV manifests containing quotes or view late-UTC departures on Operator schedule calendar.
- **Expected behavior:** CSV fields wrap and escape double quotes properly per RFC 4180, and dates group under `Africa/Addis_Ababa`.
- **Actual behavior:** Unescaped quotes corrupted columns, and late-evening departures appeared under adjacent days.
- **Root cause:** String concatenation without quote escaping in `exportCsv` and local `.slice(0, 10)` calendar keys.
- **Implemented fix:** Escaped double quotes (`""`) in `exportCsv` and replaced date grouping keys with `formatAddisDateKey`.
- **Regression test:** `npm run lint:frontend` + Playwright `Journeys 2, 3 & 6` operator workflow.
- **Retest result:** **PASS**.

#### `BG-010`
- **Severity:** P2 — Medium
- **Affected page:** Production Docker images, GitHub Actions CI pipeline, and Local Setup script
- **Affected role:** DevOps / Release Pipeline
- **Affected file:** [`.dockerignore`](../.dockerignore), [`backend/Dockerfile`](../backend/Dockerfile), [`frontend/Dockerfile`](../frontend/Dockerfile), [`.github/workflows/ci.yml`](../.github/workflows/ci.yml), [`scripts/setup-local.ps1`](../scripts/setup-local.ps1)
- **Description:** `.dockerignore` leaked unnecessary docs/tests/scripts into production Docker contexts, Dockerfiles used `npm install` rather than deterministic lockfile `npm ci`, CI lacked explicit synthetic `ADMIN_EMAIL`/`ADMIN_PASSWORD` env vars required after demo credential removal, and `setup-local.ps1` skipped `npm run seed`.
- **Reproduction steps:** Build production Docker images or inspect CI environment startup without `.env`.
- **Expected behavior:** Production containers exclude root `/docs/`, `tests/`, `infrastructure/`, `scripts/` while keeping runtime `/app/backend/src/docs/openapi.json`; CI receives synthetic test-only admin creds cleanly.
- **Actual behavior:** Larger uncleaned Docker contexts and missing seed invocation during fresh setup.
- **Root cause:** Leftover template paths and incomplete `.dockerignore`.
- **Implemented fix:** Tightened `.dockerignore` (with `!backend/src/docs/**`), switched Dockerfiles to `COPY package-lock.json` + `npm ci`, added synthetic test credentials in `ci.yml`, and added `npm run seed` to `setup-local.ps1`.
- **Regression test:** `docker build -f backend/Dockerfile --target prod` verified `openapi.json` present and `/app/docs` + `/app/tests` absent; `frontend` & `lambdas` builds exited `0`.
- **Retest result:** **PASS**.

#### `BG-011`
- **Severity:** P2 — Medium
- **Affected page:** Background Notification Lambda Worker (`lambdas/notification-worker`)
- **Affected role:** All Notification Recipients
- **Affected file:** [`lambdas/notification-worker/index.js`](../lambdas/notification-worker/index.js)
- **Description:** Direct `JSON.parse(message)` on incoming SQS/SNS records threw an unhandled error whenever a non-JSON / plain-string message arrived.
- **Reproduction steps:** Invoke notification Lambda handler with a plain-text SNS `Message` string.
- **Expected behavior:** Worker wraps plain-string payloads cleanly via `safeParse` and completes processing.
- **Actual behavior:** Unhandled `SyntaxError` rejected the batch into DLQ.
- **Root cause:** Missing `try/catch` around `JSON.parse(message)`.
- **Implemented fix:** Added `safeParse()` helper falling back cleanly to `{ rawMessage: raw }`.
- **Regression test:** `backend/tests/unit/domainLogic.test.js` Lambda handler edge-case unit test.
- **Retest result:** **PASS**.

#### `BG-012`
- **Severity:** P2 — Medium
- **Affected page:** Automated Playwright E2E Verification (`tests/e2e/`)
- **Affected role:** QA / All Roles (`PUBLIC`, `PASSENGER`, `OPERATOR`, `INSPECTOR`, `ADMIN`)
- **Affected file:** [`tests/e2e/redesign-verification.spec.js`](../tests/e2e/redesign-verification.spec.js), [`tests/e2e/booking-and-dashboards.spec.js`](../tests/e2e/booking-and-dashboards.spec.js), [`tests/e2e/comprehensive-journeys.spec.js`](../tests/e2e/comprehensive-journeys.spec.js)
- **Description:** Viewport test suite omitted `360px`, `414px`, and `480px`, `booking-and-dashboards.spec.js` used an outdated storage key (`busgo_access_token` instead of `cbp_access_token`) and skipped PDF assertions, and end-to-end Journeys 2–9 lacked complete multi-role Playwright specs.
- **Reproduction steps:** Run `npx playwright test` after auth storage key refactor.
- **Expected behavior:** All 12 viewport widths and all 9 multi-role browser E2E journeys pass deterministically.
- **Actual behavior:** Token lookup returned `401`, missing viewports went untested, and several multi-role journeys were covered only at integration level.
- **Root cause:** Stale token key constant and incomplete Playwright journey coverage.
- **Implemented fix:** Expanded responsive viewport sweep to all 12 widths (`320..1920`), fixed `cbp_access_token` + UI PDF button checks, isolated seat selection indices, and added `comprehensive-journeys.spec.js` covering Journeys 2–9.
- **Regression test:** `npx playwright test --reporter=list`.
- **Retest result:** **PASS** (`12/12` passed in `1.1m`).

#### `BG-013`
- **Severity:** P2 — Medium
- **Affected page:** Docker Compose Dev Frontend & Local Network (LAN) Proxy Communication
- **Affected role:** Public Visitors / Mobile & Tablet Testers on LAN
- **Affected file:** [`docker-compose.yml`](../docker-compose.yml), [`.env.docker.example`](../.env.docker.example)
- **Description:** Compose dev frontend defaulted `VITE_API_BASE_URL` to `http://localhost:5000/api/v1` instead of `/api/v1`.
- **Reproduction steps:** Open Compose frontend from another LAN device (`http://<LAN_IP>:5173`) and trigger any API call.
- **Expected behavior:** Browser requests `/api/v1/...` so Vite dev server proxies calls transparently to `http://backend:5000`.
- **Actual behavior:** External LAN devices sent API requests directly to their own `localhost:5000`, failing connection.
- **Root cause:** Dev Compose override hardcoding `http://localhost:5000/api/v1` even though `VITE_PROXY_TARGET=http://backend:5000` was already set.
- **Implemented fix:** Changed default `VITE_API_BASE_URL` in `docker-compose.yml` and `.env.docker.example` to `/api/v1` (consistent with `docker-compose.prod.yml`).
- **Regression test:** Live LAN HTTP verification on `http://10.232.100.35:5173/api/v1/health` (`200 OK`) and `http://10.232.100.35:5173/src/services/apiClient.js` verification.
- **Retest result:** **PASS**.

#### `BG-014`
- **Severity:** P1 — High (Security)
- **Affected page:** Passenger Bookings, Tickets & Bus Passes APIs (`GET /api/v1/bookings/me`, `GET /api/v1/bookings/:id`, `GET /api/v1/tickets/*`, `GET /api/v1/passes/*`, `GET /api/v1/payments/*`)
- **Affected role:** `PASSENGER`, `OPERATOR`
- **Affected file:** [`backend/src/models/ticket.model.js`](../backend/src/models/ticket.model.js), [`backend/src/models/busPass.model.js`](../backend/src/models/busPass.model.js), [`backend/src/repositories/booking.repository.js`](../backend/src/repositories/booking.repository.js), [`backend/src/repositories/payment.repository.js`](../backend/src/repositories/payment.repository.js)
- **Description:** Private ticket and pass validation secrets (`tokenId` raw opaque secret outside the signed `qrToken` envelope, and `qrTokenHash` SHA-256 verification digest) were serialized in passenger/booking JSON responses (only `/admin/*` endpoints had explicit attribute exclusions).
- **Reproduction steps:** Call `GET /api/v1/bookings/:id`, `GET /api/v1/tickets/me`, or `POST /api/v1/passes/purchase` as an authenticated passenger and inspect serialized JSON fields.
- **Expected behavior:** Responses include signed `qrToken` / `qrDataUrl` / reference codes ONLY, never raw `tokenId` or `qrTokenHash`.
- **Actual behavior:** `qrTokenHash` and `tokenId` were returned inside `Booking.tickets[]`, `Ticket`, and `BusPass` JSON objects.
- **Root cause:** `Ticket` and `BusPass` Sequelize models lacked `.prototype.toJSON()` scrubbing, and `booking.repository.js` / `payment.repository.js` included child models without `attributes: { exclude: ['tokenId', 'qrTokenHash'] }`.
- **Implemented fix:** Added `.prototype.toJSON()` scrubbing `qrTokenHash` and `tokenId` on `Ticket` and `BusPass` models AND excluded `['tokenId', 'qrTokenHash']` on nested includes in `booking.repository.js` and `payment.repository.js` while keeping model attributes accessible internally in services.
- **Regression test:** Added assertions in [`backend/tests/integration/ticketsPassesAndAws.test.js`](../backend/tests/integration/ticketsPassesAndAws.test.js) verifying `qrTokenHash` and `tokenId` are `undefined` across `GET /tickets/me`, `GET /bookings/:id`, and `POST /passes/purchase`.
- **Retest result:** **PASS** (`56/56` Jest suite + `12/12` Playwright E2E passed after fix).

#### `BG-015`
- **Severity:** P2 — Medium (AWS ALB / Reliability)
- **Affected page:** Backend Express HTTP server behind AWS ALB (`backend/src/server.js`)
- **Affected role:** All HTTP Clients behind Load Balancers
- **Affected file:** [`backend/src/server.js`](../backend/src/server.js)
- **Description:** Node.js Express server used the 5-second default `keepAliveTimeout`, shorter than AWS Application Load Balancer's 60-second idle connection timeout (risking intermittent `502 Bad Gateway` responses on keep-alive reuse, also observed during socket pause/restart tests).
- **Reproduction steps:** Reuse pooled HTTP keep-alive connections across >5s pauses against Express `server.js`.
- **Expected behavior:** Backend `keepAliveTimeout` (`65s`) and `headersTimeout` (`66s`) cleanly exceed AWS ALB's 60s idle timeout.
- **Actual behavior:** Idle keep-alive connections terminated cleanly by Node at 5s caused `ECONNRESET` during concurrent reuse.
- **Root cause:** Default Node HTTP server timeout settings.
- **Implemented fix:** Configured `server.keepAliveTimeout = 65000` and `server.headersTimeout = 66000` in [`backend/src/server.js`](../backend/src/server.js).
- **Regression test:** Backend Jest suite (`56/56`), Playwright E2E (`12/12`), and production Docker build verified cleanly after edit.
- **Retest result:** **PASS**.
