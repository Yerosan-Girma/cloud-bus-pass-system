# REST API Reference (`/api/v1`)

Base URL: `http://localhost:5000/api/v1` (Interactive HTML explorer: `/api/v1/docs`, Machine-readable spec: `/api/v1/openapi.json`)

All protected routes require `Authorization: Bearer <accessToken>` (and `X-CSRF-Token` when using cookie refresh/logout sessions). Responses follow `{ success, message, data, meta?, timestamp }`.

## Health & Docs
- `GET /health` (`?deep=true&strict=true`) — Server, PostgreSQL & LocalStack AWS checks.
- `GET /openapi.json` & `GET /docs` — OpenAPI 3.0.3 specification and endpoint explorer.

## Authentication (`/auth`)
- `POST /auth/register` — Register `PASSENGER` account (`201 Created`).
- `POST /auth/login` — Rate-limited login with 5-attempt exponential/15-min lockout (`423 Locked`), sets HttpOnly `refreshToken` + `csrfToken` cookies.
- `POST /auth/refresh` — Rotate refresh token with reuse-detection revocation across session family.
- `POST /auth/logout` — Revoke single session token or all sessions.
- `POST /auth/forgot-password` & `POST /auth/reset-password` — Hashed single-use password reset flow.
- `GET /auth/me` & `PATCH /auth/me` — Read/update current user profile or password.

## Public Search & Schedules (`/trips`, `/stations`)
- `GET /stations` — Search active terminals/stations.
- `GET /trips` — Search & filter scheduled trips (`origin`, `destination`, `travelDate`, `departurePeriod`, `minSeats`, `minPriceMinor`, `maxPriceMinor`, `operatorId`, `page`, `limit`).
- `GET /trips/popular-routes` — Featured transit corridors.
- `GET /trips/:id` — Trip details including active `FareRule` / `FareVersion` pricing.
- `GET /trips/:id/seats` — Real-time seat layout map with lazy expiration awareness.

## Bookings (`/bookings`)
- `POST /bookings` — Reserve seats with row-level lock, server pricing snapshot, 10-min hold, and `idempotencyKey`. Returns `409 SEAT_UNAVAILABLE` on race loss.
- `GET /bookings/me` — List passenger bookings with filter & pagination.
- `GET /bookings/:id` — Single booking details (IDOR-protected).
- `POST /bookings/:id/cancel` — Release unpaid reservation or convert confirmed paid booking into `REFUND_PENDING`.

## Payments & Refunds (`/payments`, `/refunds`)
- `POST /payments/initiate` — Create `Payment` record using PostgreSQL `totalAmountMinor` only.
- `POST /payments/webhook` — Public HMAC-SHA256 verified webhook endpoint (`x-webhook-signature`), handling idempotent replay and safe late-payment refund routing.
- `POST /payments/:id/simulate` — Non-production authenticated mock simulator triggering server-signed webhooks.
- `GET /payments/me` & `GET /payments/:id` — View payment history/status (IDOR-protected).
- `POST /refunds` & `GET /refunds/me` — Request refund on confirmed booking prior to departure / list user refunds.

## Digital QR Tickets (`/tickets`, `/inspector`)
- `GET /tickets/me` & `GET /tickets/:id` — List/view tickets including HMAC-signed QR token & DataURL (`PASSENGER` IDOR guarded).
- `GET /tickets/:id/download` — Short-lived (300s) S3 presigned PDF URL (generating on-demand if worker pending).
- `GET /tickets/:id/pdf` — Stream ticket PDF directly as `application/pdf`.
- `POST /tickets/:id/reissue` — Rotate `tokenId` and invalidate all older QR tokens.
- `POST /tickets/validate` — Inspector/Operator/Admin atomic single-use validation (`ACTIVE`/`PENDING_GENERATION` -> `USED`; `409` on replay/expired/revoked).
- `GET /inspector/trips` & `GET /inspector/validations` — Assigned inspector trips and audit history.

## Bus Passes (`/passes`)
- `GET /passes/plans` & `POST /passes/plans` — Public pass plans & Admin/Operator plan creation.
- `POST /passes/purchase` & `GET /passes/me` — Purchase and list commuter passes with QR codes.
- `POST /passes/:id/activate` & `POST /passes/:id/renew` — Activate `ON_FIRST_USE` pass or renew/top-up validity.
- `POST /passes/validate` — Atomic pass validation + single-ride deduction protected by `idempotencyKey`.
- `POST /passes/:id/revoke` — Admin/Operator pass revocation.

## Operator Fleet Portal (`/operator`, `/uploads`)
- `GET/POST /operator/buses`, `PATCH /operator/buses/:id`, `PUT /operator/buses/:id/seats`
- `POST /uploads/assets`, `DELETE /uploads/assets` — Validated JPEG/PNG/WEBP upload (`<= 4 MB`) to S3 asset bucket.
- `GET/POST /operator/routes`, `GET /operator/routes/:id/fares`, `POST /operator/fares`
- `GET/POST /operator/trips`, `PATCH /operator/trips/:id`, `POST /operator/trips/:id/cancel`
- `GET /operator/trips/:id/manifest`, `GET /operator/staff`, `POST /operator/staff`, `GET /operator/reports/revenue`

## Notifications & Admin (`/notifications`, `/admin`)
- `GET /notifications/me`, `PATCH /notifications/:id/read`, `POST /notifications/read-all`
- `GET /admin/dashboard` — Platform KPIs, fraud alerts, validation stats, live SQS/DLQ metrics, outbox status.
- `POST /admin/outbox/retry`, `POST /admin/reports/export`
- `GET /admin/refunds`, `POST /admin/refunds/:id/process`
- `GET /admin/users`, `PATCH /admin/users/:id/status`, `PATCH /admin/users/:id/role`, `GET /admin/audit-logs`
- `GET/POST/PATCH /admin/operators`, `POST/PATCH /admin/stations`
