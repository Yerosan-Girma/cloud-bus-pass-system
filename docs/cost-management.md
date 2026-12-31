# AWS Cost Management & Free Tier Verification Guide

## 1. Pre-Deployment Checklist (Required Before Any Real AWS Apply)

1. Verify current AWS account **Free Tier** eligibility (new account 12-month benefits vs Always Free limits) in AWS Billing Console (`aws sts get-caller-identity`, Billing Dashboard).
2. Confirm available AWS promotional credits and account tier (`Free` vs `Paid`).
3. Verify target region availability (default `us-east-1`, lowest per-GB storage/compute pricing and full service availability).
4. **Never deploy LocalStack as production infrastructure** and never run `provision-aws.ps1 -ConfirmRealAws` without explicit approval.

## 2. Production Architecture Options & Monthly Cost Risk Matrix

| Resource | Configuration | Free Tier / Credit Coverage | Paid Overrun Risk |
| --- | --- | --- | --- |
| **PostgreSQL Option A (Recommended Free)** | **Neon PostgreSQL Free Plan** (pooled TLS endpoint) | External hosted free tier (`0.5 GB` storage, scales cleanly with serverless) | Exceeding free storage/compute limits requires Neon paid tier |
| **PostgreSQL Option B (AWS Managed)** | **Amazon RDS PostgreSQL (`db.t3.micro` / `db.t4g.micro`) Single-AZ** | Up to `750 hrs/mo` for 12 months ONLY on eligible accounts | **Billed ~\$13–\$18/mo** after 12-month Free Tier expires or outside eligibility |
| **Frontend Hosting** | **Amazon S3 Static + CloudFront CDN** (or Nginx container on EC2) | S3 5 GB + CloudFront 1 TB data transfer out (Always Free/limited terms vary) | High egress volume exceeds free transfer allowance |
| **Compute (Serverless)** | **AWS Lambda** (HTTP API + 5 async workers, `256 MB`, reserved concurrency cap) | 1M requests + 400,000 GB-s/month Always Free | Uncapped loops or high memory/duration spikes |
| **API Gateway** | **HTTP API / REST API v1** with stage throttling (`burst: 50, rate: 25`) | 1M API calls/mo (12-month Free Tier on REST/HTTP) | High traffic beyond 12 months or unthrottled flood |
| **Messaging** | **Amazon SQS + DLQs** & **Amazon SNS** | 1M SQS requests/mo Always Free; 1M SNS HTTP/SQS publishes/mo | Paid **SMS** enabled! **SMS is disabled by default** |
| **NoSQL Event Store** | **Amazon DynamoDB** (`PAY_PER_REQUEST`, TTL enabled) | 25 GB storage + 25 WCU/RCU equivalent Always Free | Very high sustained write bursts |
| **Private Ticket PDF Bucket** | **Amazon S3** (Private, lifecycle expiration on `exports/`) | 5 GB standard storage (12 months) | Large unpurged PDF/image uploads |
| **CloudWatch Logs** | Explicit `7`-day or `14`-day log retention policy | 5 GB ingestion / archiving Free Tier | Default "Never Expire" logs growing indefinitely |
| **Container Registry / Host (Optional Docker Compose path)** | Single `t2.micro`/`t3.micro` EC2 + 1 ECR repo (`<= 500 MB`) | 750 hrs EC2 (12-mo Free Tier), 500 MB ECR | Always-on EC2 past 12 months; avoid NAT Gateways (\$32+/mo!) & RDS Proxy! |

> **Explicit Cost Guardrails Configured in This Project**:
> - **No NAT Gateways**, **no Multi-AZ RDS**, **no RDS Proxy**, **no always-running Elastic Load Balancers** in default provisioning.
> - **SMS notifications disabled by default** (`ENABLE_SMS_NOTIFICATIONS` must be explicitly `'true'` in production to avoid per-SMS charges).
> - **CloudWatch log retention** and **S3 lifecycle cleanup** (`exports/` auto-expiring after 30 days) documented and automated in `infrastructure/aws/provision-aws.ps1`.
> - **AWS Budgets Zero-Spend / Monthly \$5 Alert** recommended before any deployment.

## 3. Disclaimer

AWS Free Tier allowances change periodically by region and account age and **do not guarantee permanent \$0.00 billing**. Always configure billing alarms before running `provision-aws.ps1 -ConfirmRealAws` and run `cleanup-aws.ps1 -ConfirmRealAws` once academic/staging demonstrations finish.
