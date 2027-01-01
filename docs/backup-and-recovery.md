# Backup, Rollback & Disaster Recovery Runbook

**Policy:** Never lose committed bookings, payments, users, or private ticket/receipt PDFs during deployments or rollbacks.

---

## 1. Database Backup & Restoration (PostgreSQL)

### Option A — Neon Free Plan
- **Backups / Point-in-Time:** Neon retains short history branches (instant restore inside Neon Console -> **Branches**).
- **Logical `pg_dump` Backup Before Major Schema Changes (Windows PowerShell):**
  ```powershell
  $stamp = Get-Date -Format "yyyyMMdd-HHmmss"
  pg_dump "$env:DIRECT_DATABASE_URL" --format=custom --no-owner --no-privileges -f "backup-busgo-$stamp.dump"
  ```
- **Restoration:**
  ```powershell
  pg_restore --dbname="$env:DIRECT_DATABASE_URL" --clean --if-exists --no-owner "backup-busgo-<timestamp>.dump"
  ```
  *(Store local dumps safely outside Git; never commit `.dump` or `.sql` files to the repository.)*

### Option B — Amazon RDS PostgreSQL (When Enabled)
- Keep automated backup retention at `1–7 days` (Free Tier snapshot storage limit = `20 GB`; avoid excessive manual snapshots that exceed `20 GB`).
- Create a manual snapshot before risky upgrades (`aws rds create-db-snapshot`) and delete obsolete snapshots once verified.

---

## 2. Application Rollback Strategy (Zero Data Loss)

1. **Non-Destructive Database Migrations Rule:**
   - Automatic CI/CD rollback (`.github/actions/aws-deploy/action.yml`) and [`infrastructure/aws/rollback.ps1`](../infrastructure/aws/rollback.ps1) revert **ONLY** Docker container tags and Lambda versions—they **never** automatically run `sequelize db:migrate:undo`, because down-migrations could drop columns/tables containing newly created production bookings!
   - Keep schema migrations strictly backward-compatible (additive columns/indexes before dropping legacy fields in a later release).
2. **ECR Image Rollback (`rollback.ps1`):**
   - ECR lifecycle retains the last **3** commit-SHA tagged releases per repository.
   - Run manual rollback from Windows PowerShell via SSM:
     ```powershell
     powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\rollback.ps1 `
       -InstanceId "i-0xxxxxxxxxxxxxxxxx" `
       -ProjectPrefix "busgo-staging" `
       -Region "eu-central-1" `
       -AwsProfile "buspass-staging" `
       -ConfirmRealAws
     ```
     *(Pass `-TargetImageTag "<commit-sha>"` to pick a specific older release tag, or omit it to roll back cleanly to `/opt/busgo/.previous_image_tag`.)*
3. **Lambda Version Rollback:**
   - `deploy-lambdas.ps1` publishes immutable numeric versions (`--publish`). Pass `-LambdaFunctionName` and `-LambdaRollbackVersion` to `rollback.ps1` to repoint the `live` alias instantly.

---

## 3. Worker, S3 & Server Recovery Procedures

- **S3 Document Protection:** Private ticket & receipt buckets keep **30-day lifecycle expiration ONLY on `exports/`** (`tickets/` and `receipts/` are never auto-expired). Block Public Access prevents accidental public exposure.
- **On-Demand PDF Recovery:** If S3 upload failed or worker lagged during booking confirmation, `GET /api/v1/tickets/:id/pdf` generates and streams valid PDFKit + QR documents dynamically without blocking passenger travel.
- **Outbox & DLQ Recovery:** Failed SQS/Outbox dispatches remain safe in PostgreSQL `transactional_outbox_events` and SQS DLQs; resolve the underlying AWS issue and trigger `POST /api/v1/admin/outbox/retry` from Admin Monitoring (`/admin/monitoring`).
- **EC2 Reboot Recovery:** All containers use `restart: unless-stopped` and Nginx waits on `backend` (`service_healthy`), automatically resuming cleanly after EC2 OS updates or reboots.
