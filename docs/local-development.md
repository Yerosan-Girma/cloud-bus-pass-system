# Local Development Guide (Windows + WSL2 + Docker + LocalStack)

## 1. Prerequisites

- Node.js 20+ (verified on v22.23.5)
- Docker Desktop running (WSL 2 backend)
- Existing LocalStack container (`localstack`, endpoint `http://localhost:4566`)
- AWS CLI v2 with `localstack` profile (`us-east-1`, dummy credentials `test`/`test`)

> Reuse your existing LocalStack container (`docker start localstack`). Do not start a second conflicting LocalStack container.

## 2. Host vs. Container Networking

| Setting | Host Dev (`.env`) | Docker Compose (`docker-compose.yml`) |
| --- | --- | --- |
| `DB_HOST` / `DB_PORT` | `localhost` / `5432` | `postgres` / `5432` (host mapped to `5433`) |
| `AWS_ENDPOINT_URL` | `http://localhost:4566` | `http://host.docker.internal:4566` |
| `AWS_PUBLIC_ENDPOINT_URL` | `http://localhost:4566` | `http://localhost:4566` (keeps S3 presigned URLs browser-accessible!) |
| `VITE_PROXY_TARGET` | `http://localhost:5000` | `http://backend:5000` |

## 3. Daily Local Startup Sequence (PowerShell)

```powershell
# 1. Start existing LocalStack container & verify health
docker start localstack
Invoke-RestMethod -Uri "http://localhost:4566/_localstack/health"

# 2. Provision S3, DynamoDB, SQS/DLQs, SNS subscriptions, Lambdas & API Gateway
powershell -ExecutionPolicy Bypass -File .\infrastructure\localstack\init.ps1

# 3. Start PostgreSQL, Backend API, Local Worker & React Frontend
docker compose up -d --build

# 4. Run PostgreSQL migrations & all 3 seeders (users, fleet/routes, sample upcoming trips)
npm --workspace=backend run migrate
npm --workspace=backend run seed
docker compose exec -T backend npm run migrate
docker compose exec -T backend npm run seed
```

## 4. LocalStack Container Limitations & Exact Fallbacks

- **S3, DynamoDB, SQS (+ DLQs), SNS (+ SQS subscriptions), and API Gateway REST v1** run directly inside LocalStack (`http://localhost:4566`).
- Because the local Windows `localstack` container does not mount `/var/run/docker.sock` (which causes Lambda runtimes to report `State: Failed — Docker not available`):
  - `scripts/provision-local-aws.js` removes SQS event source mappings from `Failed` Lambdas so queue messages are never lost and falls back API Gateway `/health` to `MOCK` while also configuring `/api/v1/{proxy+}`.
  - `backend/src/jobs/localWorker.js` (`cloud-bus-pass-worker`) polls `TransactionalOutboxEvent`, SQS Booking Queue, and SQS Notification Queue, invokes all `lambdas/` handlers (`ticket-generator`, `receipt-generator`, `notification-worker`, `booking-expiration`), uploads PDFs to S3, logs analytics to DynamoDB, and releases expired seat holds automatically.
