# AWS Deployment Architecture, Region Selection & Configuration Guide

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Branches:** `testing/pre-production-stabilization` -> `deployment/aws-free-tier-setup`

---

## 1. AWS Region Evaluation (For Ethiopia / Addis Ababa Users)

Since Ethiopia does not host a local AWS Region, internet traffic exits via Ethio Telecom / international subsea cables (Djibouti -> Red Sea -> Europe or Gulf). We compared all five candidate regions:

| AWS Region | Code | Typical Addis Ababa Latency (RTT) | Opt-In Needed? | EC2 `t3.micro` / `t4g.micro` (`$/hr`) | Internet Egress (after 100 GB free) | Neon Postgres Collocation | Recommendation |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Europe (Frankfurt)** | **`eu-central-1`** | **`~110 – 140 ms`** (stable Tier-1 routing) | No | `~$0.0120` / `~$0.0096` | `$0.09 / GB` | Yes (`aws-eu-central-1`) | **RECOMMENDED PRIMARY** |
| Middle East (Bahrain) | `me-south-1` | `~100 – 130 ms` (path fluctuates) | **Yes** | `~$0.0125` / `~$0.0100` (~15–20% higher) | `~$0.117 / GB` | Limited | Optional backup only |
| Europe (Ireland) | `eu-west-1` | `~120 – 150 ms` | No | `~$0.0120` / `~$0.0096` | `$0.09 / GB` | Yes | Good EU alternative |
| US East (N. Virginia) | `us-east-1` | `~160 – 200+ ms` | No | `~$0.0104` / `~$0.0084` (cheapest) | `$0.09 / GB` | Yes | Good fallback if credits/SES already in `us-east-1` |
| Africa (Cape Town) | `af-south-1` | `~180 – 230 ms` (indirect fiber loop) | **Yes** | `~$0.0136` / `~$0.0109` (~30% higher) | **`~$0.154 / GB`** | No Neon region | **NOT RECOMMENDED** (higher latency & highest cost) |

**Chosen Default:** **`eu-central-1` (Frankfurt)** — lowest combined latency + zero opt-in friction + `$0.09/GB` egress + full service parity (SES, Lambda, ECR, CloudFront compatibility) + same-region Neon Free PostgreSQL (`aws-eu-central-1`) keeping EC2 <-> PostgreSQL queries under `~2 ms` with `$0` cross-region transfer charges.

---

## 2. Two Deployment Architectures Preserved

### Configuration A — Low-Cost Production Architecture (Default)

```mermaid
flowchart LR
  Mobile["Mobile / Web Passenger (HTTPS)"] --> CF["CloudFront *.cloudfront.net (Always Free 1TB/mo HTTPS)"]
  CF --> SG["EC2 Security Group (Ports 80 & 443 ONLY; SSM replaces SSH 22)"]
  SG --> Nginx["Nginx Container (:80) on Single t4g.small / t3.micro EC2"]
  Nginx --> WebStatic["Static Vite SPA (/assets/ cached 1y, SPA fallback)"]
  Nginx -->|/api/*| Express["Express Backend Container (:5000 private bridge)"]
  Express -->|"Pooled SSL (~2ms)"| PG["Neon PostgreSQL Free Plan / RDS Single-AZ"]
  Express -->|"Direct Unpooled LISTEN/NOTIFY"| PG
  Worker["Worker Container (OutboxRelay -> SQS/SNS/DynamoDB)"] --> PG
  Worker --> SQS["SQS Queues + DLQs (maxReceiveCount=3)"]
  SQS --> Lambdas["5 AWS Lambda Functions (No VPC NAT)"]
  Express & Lambdas --> S3["S3 Private Tickets + Assets (SSE-S3 AES256)"]
  Express & Lambdas --> DDB["DynamoDB Events Table (PAY_PER_REQUEST + TTL)"]
  Express & Worker --> SES["Amazon SES (Email Verification / Resets)"]
```

- **Why Nginx runs directly in front of Express inside EC2 (NO ALB or API Gateway loop):** CloudFront provides free TLS termination + DDoS edge protection (`1 TB/mo` Always Free), forwarding `/api/*` through EC2 Nginx directly to `http://backend:5000` inside `docker-compose.prod.yml`. Live seat polling (`/api/v1/trips/:id/changes`) connects directly to Express without timeout drops.
- **Zero-Rebuild EC2 Deployment:** GitHub Actions compiles and pushes `backend` and `frontend` images to Amazon ECR; EC2 simply runs `docker compose pull && docker compose up -d`.

### Configuration B — Scalable Cloud Architecture (Disabled By Default)

Preserved in [`infrastructure/aws/scale.yml`](../infrastructure/aws/scale.yml):
- Internal **Application Load Balancer** (`HealthCheckPath: /api/v1/health?strict=true`)
- **EC2 Auto Scaling Group** (`MinSize: 2`..`6` behind target-tracking `55%` CPU scaling)
- **Amazon API Gateway HTTP API** + **VPC Link** (`ANY /api/v1/{proxy+}`, burst `200`, rate `100`)
- **CloudWatch Queue Delay & DLQ Alarms** -> Operations SNS topic
- Deploy **only** when explicitly approved for horizontal scaling tests (`aws cloudformation deploy --template-file infrastructure/aws/scale.yml ...`), then delete cleanly via `stop-idle-resources.ps1 -ScaleStackName ...`.

---

## 3. Initial Provisioning & EC2 Setup Sequence (PowerShell)

**Step 1 — Provision Core AWS Resources (S3, DynamoDB TTL, SQS/DLQs, SNS, ECR w/ 3-image lifecycle, IAM, SG, Budgets):**
```powershell
Remove-Item Env:AWS_ENDPOINT_URL -ErrorAction SilentlyContinue
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\provision-aws.ps1 `
  -ProjectPrefix "busgo-staging" `
  -TicketBucketName "busgo-staging-tickets-<your-unique-id>" `
  -AssetBucketName "busgo-staging-assets-<your-unique-id>" `
  -Region "eu-central-1" `
  -AwsProfile "buspass-staging" `
  -AlertEmail "<your-email@example.com>" `
  -MonthlyBudgetUsd 5 `
  -CreateIamRoles `
  -CreateSecurityGroup `
  -ConfirmRealAws
```

**Step 2 — Launch One EC2 Instance (`t4g.small` ARM64 recommended, `20 GB gp3`, Amazon Linux 2023):**
- Attach IAM Instance Profile **`busgo-staging-ec2-profile`** and Security Group **`busgo-staging-web-sg`** (ports `80/443` ONLY).
- Tag the instance with **`BusGoDeploy = true`** (enables GitHub Actions SSM remote deployment).
- Paste [`infrastructure/aws/ec2-bootstrap.sh`](../infrastructure/aws/ec2-bootstrap.sh) into **User Data** so Docker, Docker Compose plugin, AWS CLI v2, SSM Agent, log rotation (`10m x 3`), and swap (if `<1.8 GB` RAM) install automatically.

**Step 3 — Push Initial Prebuilt Images & Deploy:**
```powershell
# Build for EC2 architecture (linux/arm64 for t4g.small, or linux/amd64 for t3.micro)
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\deploy-ecr.ps1 `
  -ProjectPrefix "busgo-staging" `
  -Region "eu-central-1" `
  -AwsProfile "buspass-staging" `
  -Platform "linux/arm64" `
  -ConfirmRealAws
```

**Step 4 — On EC2 (via AWS Systems Manager -> Session Manager — zero SSH needed!):**
```bash
sudo su - ec2-user
cd /opt/busgo
# Upload or paste .env.production cleanly from .env.production.example (NEVER commit to Git!)
aws ecr get-login-password --region eu-central-1 | docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.eu-central-1.amazonaws.com
docker compose --env-file .env.production -f docker-compose.prod.yml pull
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm --no-deps backend npm run migrate
docker compose --env-file .env.production -f docker-compose.prod.yml run --rm --no-deps backend npm run bootstrap-admin
docker compose --env-file .env.production -f docker-compose.prod.yml up -d
```

**Step 5 — Optionally Deploy the 5 AWS Lambda Workers (outside VPC, $0 NAT):**
```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\deploy-lambdas.ps1 `
  -ProjectPrefix "busgo-staging" `
  -Region "eu-central-1" `
  -AwsProfile "buspass-staging" `
  -ConfirmRealAws
```
When Lambdas handle SQS queues & expiration, set on EC2 `.env.production`:
```ini
WORKER_ENABLED=true        # keeps OutboxRelay flushing Postgres -> SQS/SNS/DynamoDB
BOOKING_CONSUMER=lambda
NOTIFICATION_CONSUMER=lambda
EXPIRATION_CONSUMER=lambda
```
So the EC2 worker **never** competes with AWS Lambda for SQS queue messages!
