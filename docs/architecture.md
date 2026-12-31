# System Architecture

## 1. High-Level Overview

The **Cloud-Based Bus Pass and Ticket Booking System** is a production-oriented modular JavaScript (ES6+) monorepo built for 100% local cloud emulation (Docker Compose + PostgreSQL + LocalStack AWS) and cost-conscious AWS production deployment using **AWS CLI**, **Amazon ECR**, **Amazon EC2**, **AWS Lambda**, **Amazon API Gateway**, **Amazon S3**, **Amazon DynamoDB**, **Amazon SQS**, and **Amazon SNS** (without Terraform).

```mermaid
flowchart LR
  User["Passenger / Operator / Inspector / Admin (React + Vite + Tailwind)"] --> APIGW["Amazon API Gateway / Nginx Reverse Proxy"]
  APIGW --> ExpressApp["Express.js REST API (/api/v1) - app.js / lambda.js"]
  ExpressApp --> PG["PostgreSQL (Authoritative ACID Store + Row Locks + Partial Unique Index)"]
  ExpressApp --> S3["Amazon S3 (Private Tickets & Reports / Public Bus Assets)"]
  PG --> Outbox["Transactional Outbox Table"]
  Outbox --> Relay["Outbox Relay / Lambda Worker Fallback"]
  Relay --> SQS["Amazon SQS Booking Queue + DLQ"]
  Relay --> SNS["Amazon SNS Topic"]
  Relay --> DDB["Amazon DynamoDB (Scan Audits, Activity Log, TTL Deduplication)"]
  SNS --> NotifSQS["Amazon SQS Notification Queue + DLQ"]
  SQS --> PdfLambda["Ticket & Receipt Generator Workers (PDFKit -> S3)"]
  NotifSQS --> NotifLambda["Notification Worker Lambda"]
```

## 2. Backend Layering & Separation of Concerns

- **`backend/src/app.js` vs `backend/src/server.js` vs `backend/src/lambda.js`**: `app.js` isolates Express middleware and routes so the backend runs cleanly on Docker/EC2 (`server.js` with graceful SIGTERM pool close) or AWS Lambda (`lambda.js` via `serverless-http`).
- **Routes (`backend/src/routes/v1/`)**: Endpoint wiring + Joi schema validation + JWT/RBAC middleware only (`auth`, `admin`, `trips`, `operator`, `bookings`, `payments`, `refunds`, `tickets`, `passes`, `inspector`, `notifications`, `uploads`, `docs`).
- **Middleware (`backend/src/middleware/`)**: `helmet`, restricted CORS (`withCredentials`), double-submit CSRF cookie check (`csrf.js`), login rate limiter (`rateLimiter.js`), JWT bearer + role + operator/inspector scope guards (`auth.js`), request correlation ID logging with secret redaction (`logger.js`), and centralized JSON error handler (`errorHandler.js`).
- **Controllers (`backend/src/controllers/`)**: Parse HTTP requests, construct actor context (`ipAddress`, `userAgent`, `correlationId`), call domain services, and emit uniform `ApiResponse` payloads.
- **Services (`backend/src/services/`)**: Domain rules (`auth`, `operator`, `trip`, `pricing`, `booking`, `payment`, `ticket`, `pass`, `notification`, `adminDashboard`).
- **Repositories (`backend/src/repositories/`)**: Encapsulate Sequelize queries, `FOR UPDATE` row locking, `SKIP LOCKED` worker queues, and transactions.
- **Integrations (`backend/src/integrations/`)**: AWS SDK v3 clients (`s3`, `dynamodb`, `sqs`, `sns`) enforcing non-production LocalStack endpoints, plus interchangeable payment adapters (`mockPayment.provider.js`, `chapaPayment.provider.js`).
- **Events & Workers (`backend/src/events/`, `backend/src/jobs/`, `lambdas/`)**: ACID `OutboxRelay` and `localWorker.js` consuming SQS + executing `lambdas/*` (`ticket-generator`, `receipt-generator`, `notification-worker`, `booking-expiration`, `event-processor`).

## 3. Infrastructure Provisioning Strategy (Without Terraform)

- **Local Development**: `infrastructure/localstack/init.ps1` and `scripts/provision-local-aws.js` provision LocalStack S3, DynamoDB, SQS/DLQs, SNS subscriptions, Lambdas, and API Gateway REST v1 routes idempotently.
- **Production AWS**: `infrastructure/aws/provision-aws.ps1` and `infrastructure/aws/cleanup-aws.ps1` automate repeatable AWS CLI provisioning and teardown with an explicit `-ConfirmRealAws` safety lock.
