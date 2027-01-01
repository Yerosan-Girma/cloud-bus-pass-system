# PostgreSQL Deployment, Migrations, LISTEN/NOTIFY & Backup Guide

**Engine:** PostgreSQL 16 (Sequelize ORM + `sequelize-cli`) — **No other database engine is introduced.**

---

## 1. Option Comparison: Neon Free Plan vs. Amazon RDS

| Criterion | Option A — Neon PostgreSQL Free Plan (**Recommended First**) | Option B — Amazon RDS PostgreSQL (`db.t4g.micro` Single-AZ) |
| --- | --- | --- |
| **Monthly Cost** | **`$0.00 / month` permanently** (no credit card required, no overage charges) | **`$0` ONLY within 12-month Free Tier / active credits**; otherwise **`~$14–$16/mo`** (`~$0.016/hr` + 20 GB storage) |
| **Allowances** | `1 GB` storage per project, `100 CU-hours/mo` (`0.25 CU` ~ 400h active compute), auto-suspends after 5 min idle | `750 hrs/mo`, `20 GB gp2/gp3` (Single-AZ only; never Multi-AZ or RDS Proxy!) |
| **Network Latency from EC2 `eu-central-1`** | **`~1–3 ms`** when created in **AWS Frankfurt (`aws-eu-central-1`)** | `~1–2 ms` in same VPC |
| **`LISTEN`/`NOTIFY` & Migrations Support** | **Requires two connection strings:** `DATABASE_URL` (`*-pooler.*` PgBouncer) for API queries + **`DIRECT_DATABASE_URL`** (unpooled host) for migrations & `LISTEN busgo_changes`! | Uses direct endpoint natively for both `DATABASE_URL` and `DIRECT_DATABASE_URL` |
| **Key Serverless Caveat (`CU-hours`)** | If `ENABLE_LIVE_UPDATES=true` holds `LISTEN busgo_changes` open 24/7 (`730 hrs/mo`), Neon cannot sleep after 5 min (`730 * 0.25 CU = 182.5 CU-hrs > 100 CU-hrs` Free limit around mid-month). Set `ENABLE_LIVE_UPDATES=false` during low-traffic idle staging if conserving CU-hours, or run active demos cleanly. | Runs 24/7 (only stop temporarily with `rds stop-db-instance` for up to 7 days at a time) |

> **Important Code Support Implemented:** Both [`backend/src/events/liveUpdates.js`](../backend/src/events/liveUpdates.js) (`LISTEN busgo_changes`) and [`backend/src/config/sequelize.cjs`](../backend/src/config/sequelize.cjs) (`sequelize-cli db:migrate`) now use **`DIRECT_DATABASE_URL`** (falling back to `DATABASE_URL`), enforcing TLS (`sslmode=require`, `rejectUnauthorized: true`).

---

## 2. CRITICAL Review of Existing Demo-Cleanup Migrations

Inspect both migrations BEFORE applying them to ANY existing database:

1. [`backend/migrations/202701010004-replace-demo-users.cjs`](../backend/migrations/202701010004-replace-demo-users.cjs)
   - **Behavior:** Non-destructive update of ONLY the single fixed Admin UUID (`10000000-0000-4000-8000-000000000001`) to match `ADMIN_EMAIL` and `ADMIN_PASSWORD` from environment variables, revoking old refresh tokens for that account. Leaves all real user rows untouched.
2. [`backend/migrations/202701010005-admin-only-bootstrap.cjs`](../backend/migrations/202701010005-admin-only-bootstrap.cjs)
   - **Behavior (DESTRUCTIVE TO LEGACY SEEDED DEMO IDS):** Permanently deletes ONLY legacy fixed UUIDs `10000000-0000-4000-8000-000000000002`, `...0003`, `...0004` (`ticket_validations`, `pass_usage`, `tickets`, `refunds`, `payments`, `bus_passes`, `bookings`, `support_tickets`, `users`) and reassigns legacy operators/fares to Admin.
   - **Pre-Check Rule Before Running on an Existing Database:** Always run a read-only inspection first and take a `pg_dump` backup:
     ```powershell
     # Check whether any legacy demo UUIDs or dependent bookings exist before migrating an existing DB:
     psql "$env:DIRECT_DATABASE_URL" -c "SELECT id, email, role FROM users WHERE id IN ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000004');"
     ```

---

## 3. Safe Production Migration & Admin-Only Bootstrap Commands

> **NEVER run `npm run seed` against staging/production**, because `202612270002` and `202612270003` insert sample routes/buses/trips!

On a fresh production/staging PostgreSQL database:
```powershell
# 1. Run schema migrations over DIRECT_DATABASE_URL (never pooled):
$env:NODE_ENV="production"
$env:DIRECT_DATABASE_URL="postgresql://USER:PASSWORD@HOST.aws-eu-central-1.aws.neon.tech/Ticket?sslmode=require"
npm --workspace=backend run migrate

# 2. Bootstrap ONLY the ADMIN account from env vars (zero demo passengers/operators/trips):
$env:ADMIN_EMAIL="admin@yourdomain.com"
$env:ADMIN_PASSWORD="YourStrongAdminPassword!2026"
npm --workspace=backend run bootstrap-admin
```

*(Operators and Inspectors are created afterward inside the authenticated Admin Portal (`/admin/users`) -> email + role assignment; Passengers self-register on `/auth/register`.)*
