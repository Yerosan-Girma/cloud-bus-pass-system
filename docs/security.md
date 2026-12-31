# Security Architecture & Threat Mitigations

This document details how each Phase 2 security requirement (Section 27) is enforced in code:

| Threat Category | Implemented Mitigation |
| --- | --- |
| **SQL Injection** | 100% parameterized queries via Sequelize ORM (`Op`, bound replacements) and strict Joi input schemas before controllers run. |
| **Cross-Site Scripting (XSS)** | React DOM auto-escaping, Helmet HTTP security headers (`X-Content-Type-Options`, `CSP`, `X-Frame-Options`), and strict `text/html` isolation. |
| **CSRF** | Double-submit `csrfToken` cookie paired with `x-csrf-token` header + strict `Origin` comparison against `FRONTEND_URL` on `/auth/refresh` and `/auth/logout`. Refresh tokens are stored in `HttpOnly; SameSite=Lax` cookies. |
| **Broken Access Control & IDOR** | Route-level `authenticate` + `authorize(...)` role enforcement plus object-level checks (`booking.userId === req.user.id`, operator ownership/staff scope for buses/routes/trips/manifests, inspector assignment scope for ticket/pass scans). |
| **Brute-Force Attacks** | Express login rate limiting (`rateLimiter.js`) plus database-backed 5-attempt failed login tracking triggering a 15-minute `LOCKED` cooldown (`423 Locked`). |
| **JWT Misuse** | Separate signing secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`), short-lived 15m access tokens, SHA-256 hashed refresh tokens rotated in session families with automatic **token reuse family revocation**. |
| **Double Booking** | PostgreSQL `SELECT ... FOR UPDATE` ordered deterministically + atomic conditional updates + partial unique index `booking_seats_active_trip_seat_uq` on `(trip_seat_id) WHERE is_active_lock = true`. |
| **Price Manipulation** | Authoritative minor-unit calculation exclusively inside `PricingService` from PostgreSQL `fare_versions`, immutable `fareSnapshot` JSONB per booking, and webhook verification rejecting altered `amountMinor` or `currency`. |
| **Duplicate Payments & Late Pay Races** | Unique `idempotencyKey` constraints, HMAC-SHA256 webhook signature checks, processed `eventId` tracking, and automatic `REFUND_PENDING` reconciliation for payments settling after seat expiration. |
| **Ticket Replay & Theft** | Opaque 192-bit cryptographic `tokenId` hashed via SHA-256 (`qrTokenHash`), HMAC-signed QR payloads containing **zero PII** (no phone/email), atomic single-use `USED` update under row lock, `reissue` token rotation invalidating lost/old QR codes, and duplicate-scan notifications/DynamoDB alerts. |
| **Unauthorized File Access** | Private S3 ticket bucket (`BlockPublicAcls`, `BlockPublicPolicy`, `RestrictPublicBuckets`), short-lived (300s) authenticated presigned URLs, MIME/size checks (`JPEG/PNG/WEBP`, `<= 4 MB`) for bus/operator uploads. |
| **Credential & Log Exposure** | `.gitignore` blocks `.env` artifacts; Winston `redactFormat` scrubs `password`, `authorization`, `token`, `cookie`, and secrets from logs while preserving `Symbol` logform properties. |
