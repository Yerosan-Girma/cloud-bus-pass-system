# AWS & LocalStack Integration Testing Report

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Local Emulator:** `localstack/localstack-pro` (`2026.12.0`, endpoint `http://localhost:4566` / `http://host.docker.internal:4566`)  
**Date:** 2027-01-01  

> **Scope & Honesty Statement:** Only LocalStack-emulated AWS services, CloudFormation template syntax validation, and Dockerized local fallbacks were executed here. No paid AWS production resources were created or modified (`-ConfirmRealAws` remained unset).

---

## 1. Local vs. Real AWS Boundary Clarification

| Integration | Local Execution Mechanism | Real AWS Staging / Production Mechanism | Verification Status |
| --- | --- | --- | --- |
| **Amazon S3** | LocalStack S3 (`bus-pass-tickets-local`, `bus-pass-assets-local`) | Private AWS S3 bucket (`BlockPublicAcls`, 30-day `exports/` lifecycle) + public asset bucket | **PASS (LocalStack)** — Real IAM/bucket policy requires Staging |
| **Amazon DynamoDB** | LocalStack DynamoDB (`bus-pass-events-local`, `pk`/`sk`, GSI `eventType-occurredAt-index`, TTL `ttlEpoch` enabled) | AWS DynamoDB `PAY_PER_REQUEST` table + KMS/IAM | **PASS (LocalStack)** |
| **Amazon SQS + DLQs** | LocalStack SQS (`bus-pass-booking-queue-local`, `bus-pass-booking-dlq-local`, notification queue/DLQ, `maxReceiveCount: 3`) | AWS SQS Standard queues + DLQ alarms | **PASS (LocalStack)** |
| **Amazon SNS** | LocalStack SNS (`bus-pass-notifications-local`) subscribed to notification SQS queue | AWS SNS Topic + SQS fan-out (SMS disabled unless `ENABLE_SMS_NOTIFICATIONS=true`) | **PASS (LocalStack)** |
| **AWS Lambda** | `lambdas/*` ZIPs built and uploaded; **LocalStack runtime state: `Failed`** (`Docker not available` without `/var/run/docker.sock`); logic executed directly by `cloud-bus-pass-worker` (`localWorker.js`) | Native AWS Lambda runtime (`nodejs22.x`) triggered by API Gateway (`lambda.js`) and SQS event-source mappings | **PARTIALLY VERIFIED** (Handlers & packaging verified; live AWS Lambda runtime requires AWS Staging) |
| **Amazon API Gateway** | LocalStack REST v1 API (`MOCK` `/health` route fallback, `/api/v1/{proxy+}` configured) | AWS API Gateway REST/HTTP API proxying Lambda or ALB with stage throttling (`Burst: 200` in `scale.yml`) | **PARTIALLY VERIFIED** |
| **Amazon SES** | `EMAIL_PROVIDER=disabled` locally; unit-tested SES adapter/transport failure handling | AWS SES verified domain/sender + bounce/complaint handling (`EMAIL_PROVIDER=ses`) | **NOT TESTED LIVE** (Requires real AWS SES verified sandbox/production identity) |
| **EC2 / ECR / ALB / ASG / CloudWatch** | Multi-stage Docker builds (`prod`), `aws cloudformation validate-template --template-body file://infrastructure/aws/scale.yml` | Live AWS ECR repositories, LaunchTemplate, TargetGroup, AutoScalingGroup, CloudWatch LogGroup (`14d` retention) | **PARTIALLY VERIFIED** (Builds & template valid; live provisioning requires `-ConfirmRealAws` in Staging) |

---

## 2. Detailed AWS & Fallback Verification Results

### 2.1 Amazon S3 (`s3.service.js`, `upload.service.js`)
- **Provisioned Buckets:** `bus-pass-tickets-local` (private PDFs/receipts) and `bus-pass-assets-local` (bus photos).
- **Verified Behaviors:**
  - `s3Service.headBucket()` succeeded against LocalStack.
  - Background worker generated ticket PDFs (PDFKit + QR PNG) and uploaded `.pdf` keys; `GET /api/v1/tickets/:id/download` returned short-lived (`300s`) browser-reachable presigned URLs (`AWS_PUBLIC_ENDPOINT_URL=http://localhost:4566`), and `GET /api/v1/tickets/:id/pdf` streamed `application/pdf` (`%PDF`).
  - Operator image upload endpoint (`POST /api/v1/uploads/assets`) enforced strict MIME (`image/jpeg`, `image/png`, `image/webp`) and size limits (`<= 4 MB`).
  - On-demand fallback verified: when S3 was unreachable (LocalStack stopped), `GET /api/v1/tickets/:id/pdf` generated and streamed valid PDF bytes synchronously (`200 OK`) instead of failing passenger ticket access.

### 2.2 Amazon DynamoDB (`dynamodb.service.js`, `provision-local-aws.js`)
- **Provisioned Schema:** Table `bus-pass-events-local` (`pk` HASH, `sk` RANGE), Global Secondary Index `eventType-occurredAt-index`, Billing `PAY_PER_REQUEST`.
- **Bug Found & Fixed (`BG-008`):** `UpdateTimeToLive` was previously missing in `provision-local-aws.js` and `infrastructure/aws/provision-aws.ps1`, leaving TTL disabled (`ttlEpoch` attributes never expired). Added `UpdateTimeToLiveCommand` / `aws dynamodb update-time-to-live`.
- **Re-verified Output:** `aws --endpoint-url=http://localhost:4566 dynamodb describe-time-to-live --table-name bus-pass-events-local` returned `TimeToLiveStatus: "ENABLED"`, `AttributeName: "ttlEpoch"`.
- **Verified Event Writes:** `TICKET_VALIDATED` scan audit records and outbox event deduplication keys verified via Jest `ticketsPassesAndAws.test.js`.

### 2.3 Amazon SQS, DLQs, SNS & Transactional Outbox (`outboxRelay.js`, `localWorker.js`)
- **Provisioned Queues & Topics:**
  - Booking queue `bus-pass-booking-queue-local` + RedrivePolicy (`maxReceiveCount: 3`) -> `bus-pass-booking-dlq-local`.
  - Notification queue `bus-pass-notification-queue-local` + RedrivePolicy (`maxReceiveCount: 3`) -> `bus-pass-notification-dlq-local`.
  - SNS Topic `bus-pass-notifications-local` subscribed via `sqs` protocol to notification queue.
- **Bug Found & Fixed (`BG-001`):** `backend/src/config/aws.js` omitted `sqsBookingDlqName` and `sqsNotificationDlqName`, causing `adminDashboard.service.js` DLQ depth lookups to resolve `undefined`. Added both queue properties (`AWS_SQS_BOOKING_DLQ_NAME`, `AWS_SQS_NOTIFICATION_DLQ_NAME`).
- **Observed Operational Note:** Running host tests/E2E alongside Compose `worker` shares LocalStack's default `bus-pass-booking-queue-local` name when pointed at the same LocalStack container; host-created test ticket messages pulled by Compose `worker` were safely left for retry (`Leaving message for retry: Ticket not found`) without crashing the worker.

### 2.4 AWS Lambda Functions (`lambdas/*/index.js`, `lambdas/Dockerfile`)
- Built standalone production container `cloud-bus-lambda:audit` from [`lambdas/Dockerfile`](../lambdas/Dockerfile) and packaged all 5 ZIP archives (`ticket-generator`, `receipt-generator`, `notification-worker`, `booking-expiration`, `event-processor`).
- **Bug Found & Fixed (`BG-012`):** `lambdas/notification-worker/index.js` called `JSON.parse(message)` unconditionally on SNS payloads, throwing on plain-text notifications. Replaced with `safeParse()` and added regression unit test in `domainLogic.test.js`.
- Verified handler execution directly via Jest (`domainLogic.test.js`) and Compose `worker`.

### 2.5 Reliability & Failure Recovery Under Simulated Outages

Executed via an isolated recovery test harness against live Compose containers and LocalStack:

| Simulated Failure | Observed Application Behavior | Recovery Result |
| --- | --- | --- |
| **`docker compose restart postgres backend worker`** | All 4 containers returned `(healthy)` within ~6s; `node scripts/health-check.js` passed (`200`); all DB records persisted (`users`, `trips`, `bus_pass_plans`). | **PASS** |
| **LocalStack stopped (`docker stop localstack`)** | `GET /api/v1/health` returned `200` (DB up); `GET /api/v1/health?deep=true&strict=true` returned `503` (`aws: unreachable`); new PostgreSQL ACID booking & payment **still succeeded** (`201` booking, `200 CONFIRMED` payment); on-demand ticket PDF download streamed `200 application/pdf`. | **PASS** |
| **LocalStack restarted + Re-provision + Outbox Retry** | After `docker start localstack`, `node scripts/provision-local-aws.js`, and `POST /api/v1/admin/outbox/retry` (`200 { resetCount: 14 }`), `GET /api/v1/health?deep=true&strict=true` returned `200` (`aws: connected`) and `GET /api/v1/tickets/:id/download` returned `200` with S3 presigned URL. | **PASS** |
| **Postgres stopped & restarted (`docker stop/start cloud-bus-pass-postgres`)** | Confirmed booking records remained intact after PostgreSQL restart (`200 CONFIRMED`) and `/health?deep=true&strict=true` recovered to `200` (`database: connected`). | **PASS** |

---

## 3. CloudFormation & Production Environment Guardrails
- `aws cloudformation validate-template --template-body file://infrastructure/aws/scale.yml` exited `0` (valid template).
- `environment.js` startup assertions verified via subprocess unit tests (`domainLogic.test.js`) confirming `NODE_ENV=production` **rejects** `PAYMENT_PROVIDER=mock`, missing Chapa keys, LocalStack `AWS_ENDPOINT_URL`, `test` AWS credentials, and `local_password` DB URIs.
- **Required Before AWS Staging Deployment:**
  1. Supply live Chapa sandbox/production secrets (`CHAPA_SECRET_KEY`, `CHAPA_WEBHOOK_SECRET`), `EMAIL_PROVIDER=ses` verified identity, and managed TLS PostgreSQL `DATABASE_URL` (e.g., Neon pooled or Amazon RDS).
  2. Execute `infrastructure/aws/provision-aws.ps1 -ConfirmRealAws` in staging to validate real AWS Lambda runtimes, SQS triggers, S3 IAM policies, and ALB/ASG health checks (`GET /api/v1/health?strict=true`).
