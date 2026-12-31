# Deployment Guide (AWS CLI, ECR, EC2, Docker Compose, Serverless & Cost Safety)

This project provisions real AWS resources using **AWS CLI** and **AWS SDK v3** (without Terraform) so you keep transparent control over Free Tier budgets.

## 1. Two Low-Cost PostgreSQL Options

- **Option A — Neon PostgreSQL Free Plan *(Recommended for minimal AWS spend)***: Use a pooled TLS `DATABASE_URL` from Neon Free Tier (`postgresql://...pooler.../Ticket?sslmode=require`) to avoid Amazon RDS post-12-month monthly fees while handling Lambda/EC2 bursts safely.
- **Option B — Amazon RDS PostgreSQL (`db.t4g.micro` Single-AZ)**: Deploy ONLY when your AWS account has active Free Tier RDS coverage or credits approved. Never add RDS Proxy or NAT Gateways by default.

## 2. Production Preparation

```powershell
# Validate production multi-stage Docker builds locally
docker build -f backend/Dockerfile --target prod -t cloud-bus-backend:prod .
docker build -f frontend/Dockerfile --target prod -t cloud-bus-frontend:prod .
```

Production container stack (`docker-compose.prod.yml`):
- Hardened Nginx static SPA container with `/api/` reverse proxy & long-lived `/assets/` CDN cache headers.
- Express backend running cleanly in `NODE_ENV=production` (`LOCAL_WORKER_FALLBACK=false` so real SQS/Lambda workers handle async processing).

## 3. AWS Production Rollout (Requires Explicit `-ConfirmRealAws`)

```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\provision-aws.ps1 `
  -ProjectPrefix "cloud-bus-prod" `
  -TicketBucketName "replace-with-unique-tickets-prod" `
  -AssetBucketName "replace-with-unique-assets-prod" `
  -AlertEmail "billing-alerts@example.com" `
  -MonthlyBudgetUsd 5 `
  -Region "us-east-1" `
  -ConfirmRealAws
```

What this configures automatically:
1. Private S3 ticket bucket (`BlockPublicAccess` + 30-day lifecycle expiration for temporary `exports/`) & asset bucket.
2. DynamoDB table (`PAY_PER_REQUEST`, GSI `eventType-occurredAt-index`, TTL).
3. SQS standard queues + Dead-Letter Queues (`maxReceiveCount = 3`) + SNS notification topic + SQS subscription.
4. Amazon ECR image repositories (`scanOnPush=true`).
5. CloudWatch Log Group with **14-day retention** and optional **AWS Budget email alert** (`$MonthlyBudgetUsd`).

## 4. Clean Teardown

```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\cleanup-aws.ps1 `
  -ProjectPrefix "cloud-bus-prod" `
  -TicketBucketName "replace-with-unique-tickets-prod" `
  -AssetBucketName "replace-with-unique-assets-prod" `
  -Region "us-east-1" `
  -ConfirmRealAws
```
