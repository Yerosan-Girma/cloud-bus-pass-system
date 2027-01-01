# Cloud-Based Bus Pass and Ticket Booking System

Production-oriented modular monorepo for online intercity bus ticket booking and digital commuter bus passes, designed for local development with **PostgreSQL**, **Docker Compose**, and **LocalStack AWS** (`http://localhost:4566`), and prepared for low-cost AWS deployment using **AWS CLI**, **Amazon ECR**, **Amazon EC2**, **AWS Lambda**, **Amazon API Gateway**, **S3**, **DynamoDB**, **SQS**, and **SNS** (no Terraform).

See the [upgrade guide](docs/booking-upgrade.md) for existing installations, a page-by-page walkthrough, email verification and optional AWS scaling.

## Technology Stack

- **Frontend**: React 18 (Vite), JavaScript ES6+, Tailwind CSS, React Router v7, Axios (with JWT refresh & CSRF), TanStack Query, React Hook Form, Lucide React
- **Backend**: Node.js 22, Express.js, JavaScript ES6+, PostgreSQL (`Ticket`), Sequelize ORM, JWT authentication, bcrypt, Joi validation, AWS SDK v3, PDFKit, QRCode
- **Cloud Services**: Amazon S3 (private tickets/receipts & bus images), AWS Lambda (HTTP adapter + 5 background workers), Amazon DynamoDB (high-volume scans/activity + TTL), Amazon API Gateway, Amazon SQS + DLQs, Amazon SNS, optional Amazon SES
- **DevOps & Testing**: Docker, Docker Compose (dev + production Nginx multi-stage builds), LocalStack, AWS CLI, GitHub Actions, Jest, Supertest, Vitest, Playwright, k6 scripts

## Implemented Capabilities

1. **Authentication, RBAC & Session Security**: Registration, bcrypt passwords, rate-limited login with 5-attempt lockout, JWT access tokens, HttpOnly rotated refresh cookies with reuse family revocation, double-submit CSRF protection, forgot/reset password, and role isolation (`PASSENGER`, `OPERATOR`, `INSPECTOR`, `ADMIN`).
2. **Double-Booking & Fare-Tamper Prevention**: PostgreSQL `SELECT ... FOR UPDATE` deterministic seat locking, partial unique SQL lock (`booking_seats_active_trip_seat_uq`), 10-minute reservation expiration + background sweeper (`SKIP LOCKED`), immutable minor-unit `FareVersion` snapshots computed strictly server-side.
3. **Payment & Late-Settlement Safety**: Pluggable gateway interface (`MockPaymentProvider` & optional `ChapaPaymentProvider`), HMAC-SHA256 webhook verification, idempotent duplicate webhook handling, amount/currency tamper rejection, and automatic `REFUND_PENDING` reconciliation if payment settles after reservation expiry.
4. **Digital QR Tickets & Commuter Bus Passes**: Background PDFKit ticket & receipt PDF generation into private S3 with 300s presigned download URLs + direct PDF stream fallback, HMAC-signed zero-PII QR tokens, ticket reissue rotating `tokenId` and invalidating old QRs, atomic single-use scan validation, plus Daily/Weekly/Monthly/Route-Specific/Multi-Ride bus passes.
5. **Event-Driven AWS Integration**: Transactional Outbox table -> `OutboxRelay` -> LocalStack/AWS SQS (with DLQs), SNS notification topic fan-out, and DynamoDB scan/activity/notification audit logs, plus `GET /api/v1/docs` (OpenAPI 3.0.3).
6. **Full Role-Based Web Application**: Public search, interactive bus seat layout picker, checkout, local mock webhook simulator, Passenger Dashboard, Operator Fleet/Routes/Fares/Trip Scheduler/S3 Image Upload Portal, Inspector QR Scanner & History, and Admin Console (KPIs, fraud alerts, refund approvals, SQS/Outbox monitoring & S3 CSV/JSON exports).

## Quick Start (Windows PowerShell)

```powershell
cd C:\Users\yeros\project\cloud-bus-pass-system

npm ci

# 1. Start your existing LocalStack container (do not launch a conflicting one)
docker start localstack
Invoke-RestMethod -Uri "http://localhost:4566/_localstack/health"

# 2. Provision S3, DynamoDB, SQS/DLQs, SNS subscriptions, Lambdas & API Gateway
powershell -ExecutionPolicy Bypass -File .\infrastructure\localstack\init.ps1

# 3. Start PostgreSQL, Backend API, Local Worker & React Frontend
docker compose up -d --build

# 4. Run PostgreSQL migrations & all 3 seeders (users, baseline operator/routes, sample trips)
docker compose exec -T backend npm run migrate
# Only for a new development database
docker compose exec -T backend npm run seed
```

### Seeded Local Test Accounts (`LocalPass123!`)
- **Passenger**: `passenger@cloudbus.local`
- **Operator**: `operator@cloudbus.local`
- **Inspector**: `inspector@cloudbus.local`
- **Administrator**: `admin@cloudbus.local`

### Running Automated Verification Tests

```powershell
npm run lint:frontend
npm run test:frontend
npm run build:frontend
npm run test:backend
npx playwright test
node scripts/health-check.js
```

## Documentation Directory

- [Database & DynamoDB CLI Commands](./docs/command.md)
- [Software Architecture](./docs/architecture.md)
- [Database Design & Mermaid ERD](./docs/database.md)
- [Workflow Sequence & State Diagrams](./docs/workflows.md)
- [REST API Reference](./docs/api.md) (or browse `http://localhost:5000/api/v1/docs`)
- [Local Development Guide](./docs/local-development.md)
- [Security Architecture](./docs/security.md)
- [Scalability & Reliability Report](./docs/scalability-report.md)
- [Testing & Verification Report](./docs/testing-report.md)
- [AWS CLI Deployment Guide](./docs/deployment.md)
- [AWS Cost Management & Free Tier Guardrails](./docs/cost-management.md)
