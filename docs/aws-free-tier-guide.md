# AWS Free Tier, Credits & Always Free Eligibility Guide

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Policy Reference:** Current AWS Free Tier structure (`Free Plan` vs `Paid Plan` credits, `Always Free`, `T4g` trial, legacy `12-Month Free Tier`).

---

## 1. Distinguishing Three Different AWS Free Mechanisms

Never lump AWS "Free Tier" allowances into a single bucket—every component in BusGo Cloud falls under a distinct eligibility category:

| Category | Duration | What Happens When Exhausted / Expired | Applies To BusGo Services |
| --- | --- | --- | --- |
| **New Account Credits (`Free Plan` / Sign-up Credits)** | Up to **6 months** from account creation (up to `$200`: `$100` instant + `$100` onboarding tasks) | On **Free Plan**, workloads stop/require upgrade rather than charging; on **Paid Plan**, normal Pay-As-You-Go billing starts automatically | Offset eligible compute, EBS, Public IPv4, ECR, RDS, SES Essentials |
| **Legacy / Specific 12-Month Free Tier & Trials** | **12 months** from sign-up (or **through Dec 31, 2027** for EC2 `t4g.small` Free Trial!) | Standard On-Demand hourly/GB rates apply automatically once trial hours or months finish | `750 hrs/mo` EC2 (`t4g.small` trial or `t2/t3.micro`), `750 hrs/mo` 1 Public IPv4 attached to EC2, `30 GB` EBS, `5 GB` S3, `500 MB/mo` ECR |
| **Always Free Tier** | **Permanent** (non-expiring monthly caps for all accounts) | Only usage strictly *above* monthly thresholds incurs standard On-Demand fees | CloudFront (`1 TB/mo` + `10M` HTTPS reqs), Lambda (`1M` reqs + `400k GB-s`), DynamoDB (`25 GB` + `25 WCU/RCU`), SQS (`1M` reqs), SNS (`1M` publishes), CloudWatch Logs (`5 GB/mo` ingest/archive) |

---

## 2. How Each BusGo Cloud Service Maps to Free Allowances

1. **Compute — Configuration A (`t4g.small` ARM64 vs `t3.micro` x86_64):**
   - **Recommended:** `t4g.small` (2 vCPU, 2 GB RAM, ARM64 Graviton2) leverages AWS's extended **T4g Free Trial (`750 hrs/mo` through Dec 31, 2027)** when eligible on your account plan, giving 2 GB RAM cleanly for Nginx + Express + Worker without OOM swap thrashing.
   - **Alternative:** `t3.micro` (2 vCPU, 1 GB RAM, x86_64) eligible under 12-month Free Tier (`750 hrs/mo`, requires 1 GB swap file configured in `ec2-bootstrap.sh`).
   - **Hard Rule:** Run **1 EC2 instance** max on Configuration A. Running **2 instances** consumes `1,460+` hours/month -> immediately exceeding `750` free compute hours AND `750` free Public IPv4 hours (`$0.005/hr` excess)!

2. **Public IPv4 Address (`$0.005/hr` trap):**
   - AWS bills `$0.005/hr` (`~$3.65/mo`) for **every** public IPv4 address (running, attached Elastic IP, or idle Elastic IP!).
   - Free Tier grants **750 free hours/month ONLY for a Public IPv4 attached to a running 12-month Free Tier EC2 instance**—**idle/unattached Elastic IPs ALWAYS cost `$0.005/hr`**! Never leave an unattached Elastic IP in your account.

3. **Amazon EBS Storage (`gp3`):**
   - Use **`gp3` 20 GB** root volume (leaves 10 GB buffer inside the `30 GB` 12-month EBS Free Tier; baseline `3,000 IOPS / 125 MB/s` included free; `$0.08/GB-mo` after Free Tier = `$1.60/mo` for 20 GB). Never allocate >30 GB or custom provisioned IOPS/throughput.

4. **PostgreSQL Hosting (`Neon Free Plan` vs `RDS`):**
   - **Option A (`Neon Free Plan` - Recommended):** **$0/mo permanently**, zero AWS billing risk, `1 GB` storage, `100 CU-hours/mo` (scales to zero after 5 min idle), native `aws-eu-central-1` region. **Caveat:** disable 24/7 idle `LISTEN` keep-alive or verify CU-hour usage so an always-open TCP socket doesn't consume `182.5 CU-hrs/mo`! (Full details in [database-deployment.md](database-deployment.md)).
   - **Option B (`Amazon RDS db.t4g.micro` Single-AZ):** Eligible ONLY if account retains 12-month RDS Free Tier (`750 hrs/mo`, `20 GB` `gp2`/`gp3`). Otherwise **`~$9–$13/mo` immediately** (`$0.012–$0.016/hr` + storage). **Never enable Multi-AZ or RDS Proxy by default.**

5. **HTTPS Without Paying For ALB (`$16–$18/mo` saved):**
   - Putting an **AWS Application Load Balancer** continuously in Configuration A costs ~$16–$22/month + LCU charges + Public IPv4 charges!
   - Instead, terminate HTTPS via **Amazon CloudFront** (`*.cloudfront.net` included in **Always Free: `1 TB/mo` egress + `10M` HTTPS requests!**) OR Nginx + Let's Encrypt on an existing subdomain/domain (`$0/mo`).

6. **Services Kept `$0` or Strictly Disabled Unless Explicitly Needed:**
   - **NAT Gateway:** Disabled (`$0` vs `~$32/mo + data`!) — run EC2 in default public subnet with SG locked to `80/443`, and run Lambdas **outside VPC** (no NAT needed to reach AWS S3/DynamoDB/SQS/SNS or Neon public TLS endpoint!).
   - **SMS Notifications:** Disabled cleanly (`smsSkippedByCostGuard: true` in `notification.service.js`).
   - **CloudWatch Retention:** Explicitly `14 days` (never `"Never Expire"`), keeping storage inside `5 GB` Always Free.
   - **ECR Retention:** Lifecycle rule caps repos to **3 images** max (`untagged` expired after `1 day`), keeping total ECR storage under `~500 MB`.
