# Production & AWS Staging Readiness Checklist

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Branch:** `testing/pre-production-stabilization`  
**Date:** 2027-01-01  

---

## 1. Local Pre-Deployment Gates

| Check | Status | Observed Evidence |
| --- | --- | --- |
| Backend Automated Tests (Unit, Integration, 100-Request Race) | **PASS** | `npm run test:backend`: **`12/12` suites, `56/56` tests passed** (`0` skipped, `0` failed) |
| Frontend ESLint & Unit Test & Vite Prod Build | **PASS** | `eslint src` (`0` warnings/errors), Vitest `1/1`, Vite build `3,156` modules in `15.09s` |
| End-to-End Browser Verification (Journeys 1–9 + 12 Viewports) | **PASS** | `npx playwright test`: **`12/12` specs passed** on Edge/Chromium across `320px..1920px` |
| Container Stack (`docker compose up -d --build` + `health-check.js`) | **PASS** | `postgres`, `backend`, `worker`, `frontend`, `localstack` all `Up` & healthy |
| Production Docker Images & `.dockerignore` Hygiene | **PASS** | `backend:prod`, `frontend:prod`, `lambdas` built cleanly; `openapi.json` retained, dev docs/tests excluded |
| CloudFormation Syntax (`infrastructure/aws/scale.yml`) | **PASS** | `aws cloudformation validate-template` exited `0` |
| Dependency Vulnerability Scan (`npm audit --omit=dev`) | **PASS (Monitored)** | `0` Critical, `0` High, `2` Moderate (`uuid <11.1.1` via Sequelize transitive dependency) |
| LocalStack AWS Integrations (S3, DynamoDB TTL, SQS/DLQ, SNS) | **PASS** | All queues, DLQs (`maxReceiveCount: 3`), SNS subscriptions, buckets, and DynamoDB TTL verified |
| Outage & Restart Recovery Drills | **PASS** | Postgres & worker restarts preserve data; on-demand PDF & `outbox/retry` recover after AWS loss |
| Staged Read Performance (`10->100` VUs) & Mixed Conflict Integrity | **PASS** | `236.35ms` P95 (<500ms), `0%` read failures; `60` won / `40` `409` conflicts, `0` double bookings |
| Single-Node Stress (`250–500` VUs) & Live Concurrent Logins | **PARTIALLY VERIFIED** | Zero server/HTTP errors (`0%` / `0.05%`), but single Node CPU (`102.95%`) exceeded P95 target — requires >=2 replicas + ALB in Staging |
| Multi-Browser Engines (`Firefox`, `WebKit`) & Live Camera Scan | **NOT TESTED** | Not installed locally / headless CI lacks physical camera |
| Real AWS Staging Infrastructure (ALB, ECS/EC2, Lambda, SES, Chapa) | **BLOCKED (Requires AWS Staging)** | Intentionally deferred pending user approval & real AWS/Chapa/SES staging credentials |

---

## 2. Deployment Decision

### **Decision: `READY FOR AWS STAGING`**
*(Not ready for unvalidated direct-to-production launch without completing the AWS Staging verification gate below.)*

**Evidence Supporting `READY FOR AWS STAGING`:**
1. Every core functional workflow across all 4 roles (`PASSENGER`, `OPERATOR`, `INSPECTOR`, `ADMIN`), financial integer minor-unit calculations, HMAC webhook verification, single-use QR ticket/pass concurrency locks (`1` winner / `99` conflicts out of `100` bursts), and 12 responsive viewports passed cleanly (`56/56` Jest, `12/12` Playwright E2E, `1/1` Vitest, `0` lint errors).
2. Critical pre-production defects—including missing SQS DLQ metrics (`BG-001`), proxy/multi-origin CORS (`BG-002`), strict production startup guardrails (`BG-003`), `Africa/Addis_Ababa` timezone search boundaries (`BG-005`), DynamoDB TTL activation (`BG-008`), LAN proxy URL routing (`BG-013`), private `qrTokenHash`/`tokenId` API stripping (`BG-014`), and Express ALB keep-alive timeout tuning (`BG-015`)—are fixed at root cause with regression tests.
3. Container health checks, production builds, CloudFormation validation, and dependency failure recovery (PostgreSQL & LocalStack restarts + outbox retry) all passed cleanly.

**Why Real AWS Staging Validation Is Still Mandatory Before Public Production:**
1. LocalStack Pro ran without Docker socket access (`Lambda` state `Failed`), so real AWS Lambda ZIP/container execution, SQS event-source triggers, and IAM roles remain unexecuted outside AWS Staging.
2. Email (`Amazon SES`), live Chapa sandbox/production callbacks over HTTPS/TLS, multi-node ALB + Auto Scaling horizontal latency under >=250 VUs, and CloudWatch alarms require real cloud infrastructure.
3. Multi-engine browser QA (`Firefox`, `WebKit`) and physical mobile device camera QR scanning at a real terminal should run against the deployed Staging HTTPS URL.

---

## 3. AWS Staging Rollout Gate Checklist (Next Phase)

1. Provision isolated Staging AWS resources with `infrastructure/aws/provision-aws.ps1 -ConfirmRealAws` and budget alerts (`$MonthlyBudgetUsd`).
2. Configure managed TLS PostgreSQL (`DATABASE_URL` with `sslmode=require`), real `CHAPA_SECRET_KEY` / `CHAPA_WEBHOOK_SECRET`, verified SES identity (`EMAIL_PROVIDER=ses`), and strong secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `QR_SIGNING_SECRET`, `ADMIN_PASSWORD`).
3. Push Docker images to Amazon ECR and deploy >=2 backend instances / tasks behind ALB (`HealthCheckPath: /api/v1/health?strict=true`, SSL/HTTPS termination).
4. Re-run `k6` stress & mixed write tests against >=2 ALB-backed replicas to confirm P95 `<500ms` reads and `<1000ms` bookings at 250–500 VUs.
5. Verify real Chapa webhook signatures, real SES email verification/reset flows, physical smartphone camera QR scanning over HTTPS, and CloudWatch DLQ alarms before cutting over to production.
