# AWS Staging Verification Runbook & Test Record

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Current Phase Gate:** **Pre-Provisioning Prepared Locally — Real AWS Staging Execution Pending Explicit User Approval**

> **Honesty Rule:** Every check below requires live execution against deployed AWS Staging resources (`provision-aws.ps1 -ConfirmRealAws`, EC2/CloudFront, Neon/RDS, Chapa Sandbox, SES Sandbox). Nothing below is marked `PASS` until actually executed and verified against live AWS Staging outputs.

---

## 1. Live Staging Verification Checklist (Execute After Staging Approval)

| Check Area | Verification Step / Command | Target Evidence | Status |
| --- | --- | --- | --- |
| **Account, Plan & Credits Audit** | Check AWS Account Settings, Credits, Free Tier page, Budgets `$1/$3/$5` | Screenshots / `check-costs-and-resources.ps1` output | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Website Access & HTTPS** | Open `https://<cloudfront-or-domain>` over mobile & desktop; verify `http://` -> `301 https://` | TLS lock icon, valid ACM/LE cert, SPA deep-link reload `200` | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Security Headers & Closed Ports** | Confirm ports `22`, `5000`, `5432`, `4566` timed out externally; SSM Session Manager works | `Test-NetConnection` timeout on internal ports | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Auth, Email Verification & SES** | Register passenger -> receive real SES sandbox verification email -> login -> reset password | Verified SES delivery ID + `200 OK` | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **All 4 Role Portals** | Sign in as Admin (`bootstrap-admin`), create Operator & Inspector via Admin UI, open all 4 dashboards | HTTP `200` role isolation + profile saves | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Trip Search & Live Seat Polling** | Search trips across 2 browsers; select seat in tab 1 -> confirm tab 2 shows `RESERVED` via `LISTEN busgo_changes` | `/api/v1/trips/:id/changes` `updated: true` | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Chapa Sandbox Payment & Webhook** | Initiate Chapa `CHASECK_TEST-*` checkout -> complete sandbox pay -> confirm webhook + S3 ticket PDF | Verified Chapa `tx_ref` + booking `CONFIRMED` + receipt | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **S3 Presigned URLs & Uploads** | Operator uploads bus image -> `200` presigned preview; Passenger downloads ticket PDF (`300s` presigned URL) | Direct S3 HTTPS GET `200` (`BlockPublicAccess` intact) | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Physical Mobile QR Camera Scan** | Inspector opens `/inspector/scan` over HTTPS on Android/iOS camera -> scans passenger QR once -> second scan rejected | `Valid — Boarding Approved` -> `ALREADY_USED` `409` | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Digital Bus Pass Validation** | Buy pass -> activate -> physical scan -> verify `remainingRides` & ride history | Ride count decremented cleanly | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **PostgreSQL, DynamoDB, SQS, SNS, Lambda** | Inspect live DynamoDB `ttlEpoch` items, SQS message counts (`DLQ = 0`), CloudWatch `/aws/lambda/*` logs | Live invocation RequestId in CloudWatch (`14d` retention) | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **CloudWatch Alarms & Billing Alerts** | Trigger test budget/DLQ alarm email notification | Delivery confirmed in alert inbox | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **CI/CD OIDC Redeploy & Rollback** | Push change to `develop` -> confirm GitHub Actions updates EC2 via SSM without DB loss -> test `rollback.ps1` | Zero downtime & bookings intact across redeploy/rollback | `NOT TESTED — AWAITING STAGING APPROVAL` |
| **Backup & Restore Drill** | Run `pg_dump` against staging DB -> test restore into disposable branch/DB | All counts & integrity preserved | `NOT TESTED — AWAITING STAGING APPROVAL` |

---

## 2. Recorded Local Pre-Staging Validations (Executed on `deployment/aws-free-tier-setup`)

- See [functional-testing-report.md](functional-testing-report.md), [performance-testing-report.md](performance-testing-report.md), and [aws-integration-testing.md](aws-integration-testing.md) for all Phase 1 local results (`56/56` Jest, `12/12` Playwright E2E, `k6` 10–500 VU benchmarks, LocalStack S3/DynamoDB/SQS/SNS/outage drills, and `scale.yml` validation).
- Remaining real-cloud checks intentionally wait for explicit cost/provisioning authorization from the user.
