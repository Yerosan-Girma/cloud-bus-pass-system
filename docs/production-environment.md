# Production & Staging Environment Configuration Guide

**Template:** [`.env.production.example`](../.env.production.example)  
**Validation Rules:** [`backend/src/config/environment.js`](../backend/src/config/environment.js)

---

## 1. Mandatory Production Startup Guardrails

When `NODE_ENV=production`, [`backend/src/config/environment.js`](../backend/src/config/environment.js) automatically refuses to boot if any unsafe development setting is detected:
- `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `QR_SIGNING_SECRET` must each be **>= 32 characters** and must NOT start with `local_dev_`.
- `PAYMENT_PROVIDER` **cannot** be `mock`; `PAYMENT_PROVIDER=chapa` requires both `CHAPA_SECRET_KEY` and `CHAPA_WEBHOOK_SECRET`.
- `AWS_ENDPOINT_URL` **cannot** point to `localhost`, `127.0.0.1`, `[::1]`, or `host.docker.internal` (LocalStack is strictly forbidden).
- `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` **cannot** be `'test'`. Leave AWS access keys completely unset on EC2/Lambda so IAM Instance Profiles / Execution Roles supply short-lived STS credentials automatically.
- `DATABASE_URL` and `DIRECT_DATABASE_URL` **cannot** contain `local_password`.
- If `EMAIL_PROVIDER=ses`, `SES_FROM_EMAIL` is mandatory.
- If `ADMIN_PASSWORD` is supplied, length must be **>= 10 characters**.

---

## 2. Complete Variable Matrix

| Variable | Purpose | Recommended Staging / Production Value |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode & security middleware | `production` |
| `PORT` | Internal Express listen port (behind Nginx `:80/:443`) | `5000` (never exposed directly in SG) |
| `FRONTEND_URL` | Primary HTTPS origin for CORS, CSRF, resets, Chapa return | `https://<dist>.cloudfront.net` or `https://busgo.yourdomain.com` |
| `CORS_ORIGINS` | Comma-separated allowed browser origins | Match `FRONTEND_URL` |
| `VITE_API_BASE_URL` | Build arg compiled into Vite frontend | `/api/v1` (routes seamlessly through Nginx proxy) |
| `DATABASE_URL` | Pooled PostgreSQL TLS URL for API queries | `postgresql://.../Ticket?sslmode=require` (Neon `-pooler` or RDS) |
| `DIRECT_DATABASE_URL` | **Direct unpooled** Postgres TLS URL for migrations & `LISTEN busgo_changes` | `postgresql://.../Ticket?sslmode=require` (Neon non-pooler host!) |
| `PG_SSL_REJECT_UNAUTHORIZED` | Enforce CA certificate verification | `true` |
| `DB_POOL_MAX` | Sequelize max connection pool per Express container | `10` (EC2) or `2` (HTTP Lambda) |
| `ENABLE_LIVE_UPDATES` | PostgreSQL `LISTEN`/`NOTIFY` subscriber toggle | `true` (`false` only if testing Neon serverless sleep/zero CU burn) |
| `AWS_REGION` | AWS deployment region | `eu-central-1` |
| `AWS_S3_TICKET_BUCKET` | Private encrypted ticket/receipt PDF bucket | `<prefix>-tickets-unique` |
| `AWS_S3_ASSET_BUCKET` | Private encrypted asset bucket (served via presigned URLs) | `<prefix>-assets-unique` |
| `AWS_DYNAMODB_TABLE` | Events & scan audits table with `ttlEpoch` | `<prefix>-events` |
| `AWS_SQS_QUEUE_NAME` / `AWS_SQS_BOOKING_DLQ_NAME` | Async PDF/receipt queue + DLQ | `<prefix>-booking-queue` / `<prefix>-booking-dlq` |
| `AWS_SQS_NOTIFICATION_QUEUE_NAME` / `AWS_SQS_NOTIFICATION_DLQ_NAME` | Async notification queue + DLQ | `<prefix>-notification-queue` / `<prefix>-notification-dlq` |
| `AWS_SNS_TOPIC_NAME` | Notification topic (SMS disabled by code guard) | `<prefix>-notifications` |
| `EMAIL_PROVIDER` / `SES_FROM_EMAIL` | Amazon SES delivery mode & verified sender | `ses` / verified sender address (or `disabled` until sandbox recipient added) |
| `PAYMENT_PROVIDER` / `CHAPA_*` | Chapa API & webhook HMAC secret | `chapa` + **`CHASECK_TEST-*` in staging ONLY**; live keys strictly in production |
| `BOOKING_CONSUMER`, `NOTIFICATION_CONSUMER`, `EXPIRATION_CONSUMER` | Prevents EC2 worker competing against active AWS Lambdas | `worker` (EC2-only) or `lambda` (when AWS Lambdas active) |

---

## 3. Optional AWS Systems Manager Parameter Store (Standard Parameters — Free!)

Standard SSM parameters (up to `10,000` parameters, standard throughput) cost **`$0.00/month`**! Instead of scattering secrets manually, store production values securely under `/busgo/<prefix>/`:
```powershell
aws --profile buspass-staging --region eu-central-1 ssm put-parameter `
  --name "/busgo/busgo-staging/JWT_ACCESS_SECRET" `
  --type "SecureString" `
  --value "<48-char-secret>"
```
`ec2-instance-policy.json` already grants EC2 `ssm:GetParametersByPath` scoped exclusively to `arn:aws:ssm:*:*:parameter/busgo/${PROJECT_PREFIX}/*`.
