# AWS Cost Estimation Report (`eu-central-1` Primary / `us-east-1` Baseline)

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Pricing Baseline:** Official AWS On-Demand pricing & Always Free / Free Tier allowances verified for `eu-central-1` (Frankfurt, recommended) and `us-east-1` comparison.  

---

## 1. Monthly Cost Estimation — Configuration A (Low-Cost Production / Staging)

Assumptions for a realistic low-to-medium pilot transit deployment (~5,000–25,000 API requests/mo, ~500 digital tickets/receipts/mo, 24/7 uptime `730 hrs/mo`, 1 EC2 instance, Neon PostgreSQL Free Plan, CloudFront HTTPS):

| AWS / Cloud Service | Resource Configuration | Est. Monthly Usage | Free Tier / Credits Eligibility | Monthly Cost Before Credits (`eu-central-1`) | Monthly Cost With Free Tier / `$100–$200` Credits | Monthly Cost After Free Tier & Credits Expire | Unexpected Charge Triggers | Shutdown / Stop Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **EC2 Compute** | `1x t4g.small` (2 GB RAM, ARM64) *(or `t3.micro` fallback)* | `730 hrs` (24/7) | `750 hrs/mo` (`t4g.small` T4g trial thru Dec 31, 2027 *or* 12-mo `t3.micro`) | `~$13.87` (`t4g.small` ~$0.019/hr) / `~$8.76` (`t3.micro` $0.012/hr) | **`$0.00`** | **`~$8.76` (`t3.micro`) – `$14.00` (`t4g.small`)** | Leaving a 2nd EC2 instance running (>750h combined) | `stop-idle-resources.ps1 -StopEc2InstanceId ...` (compute stops billing; EBS stays) |
| **EBS Storage** | `20 GB gp3` SSD (`3000 IOPS / 125 MB/s` baseline) | `20 GB-mo`, 0 snapshots >1 GB | `30 GB-mo` 12-mo Free Tier | `~$1.90` (`~$0.095/GB-mo` EU; `$0.08/GB` US) | **`$0.00`** *(Free Tier/credits)* | **`~$1.60 – $1.90`** | Unattached orphaned EBS volumes or snapshots left after deleting EC2 | `ec2 delete-volume` on unattached volumes; snapshot cleanup |
| **Public IPv4 Address** | `1` Public IPv4 attached to EC2 | `730 hrs` | `750 hrs/mo` **only** while attached to 1 12-mo Free Tier EC2 | `~$3.65` (`$0.005/hr`) | **`$0.00`** *(12-mo Free Tier/credits)* | **`$3.65`** | Idle/unattached Elastic IP (`$0.005/hr` ALWAYS!) or 2nd instance IP | `stop-idle-resources.ps1 -DeleteUnattachedElasticIps` |
| **Amazon ECR** | Private backend & frontend repos, lifecycle cap = `3` images | `~0.4 – 0.8 GB` total | `500 MB/mo` private storage (12-mo Free Tier) | `~$0.05 – $0.08` (`$0.10/GB-mo`) | **`$0.00`** | **`$0.05 – $0.08`** | Pushing every commit without lifecycle rule -> GB bloat | Lifecycle rule `max 3` + `-PruneOldEcrImages` |
| **Amazon S3** | Ticket/Receipt bucket (private) + Asset bucket | `< 0.5 GB`, ~2k GET/PUT | `5 GB` Standard, 20k GET, 2k PUT (12-mo Free Tier) | `~$0.02` (`~$0.0245/GB` EU; `$0.023` US) | **`$0.00`** | **`$0.02 – $0.05`** | Unlimited bus image uploads or public egress abuse | Keep `<=4 MB` app cap + `30d` `exports/` lifecycle |
| **CloudFront CDN (HTTPS)** | 1 distribution fronting EC2 Nginx `:80` | `5 GB` egress, `100k` HTTPS reqs | **Always Free:** `1 TB/mo` egress + `10M` reqs | `$0.00` | **`$0.00`** | **`$0.00`** | Exceeding `1 TB/mo` egress or adding CloudFront Logs to S3 | Disable distribution (`aws cloudfront delete-distribution`) |
| **Data Transfer Out (Direct EC2)** | Bypassed mostly via CloudFront (`$0`); minor Chapa/API | `< 1 GB` direct + <10 GB | **Always Free:** `100 GB/mo` Internet DTO shared | `$0.00` | **`$0.00`** | **`$0.00`** | Cross-region traffic (e.g., EC2 `eu-central-1` talking to `us-east-1` DB = `$0.02/GB`!) | Keep EC2, S3, Neon DB in same region (`eu-central-1`) |
| **AWS Lambda** | `5` worker functions (`256 MB`, no VPC/NAT, 5m schedule + SQS) | `~15k` invokes (`~5k` GB-s) | **Always Free:** `1M` reqs + `400,000 GB-s/mo` | `$0.00` | **`$0.00`** | **`$0.00`** | Infinite SQS retry loop without DLQ (`maxReceiveCount: 3`), provisioned concurrency | Set `BOOKING_CONSUMER=worker`, delete ESM or EventBridge rule |
| **API Gateway (HTTP API)** | Optional HTTPS route (`Config B` / Lambda direct) | `~5k` reqs (or `$0` unused in Config A) | `$1.00/1M` reqs (12-mo 1M/mo HTTP API Free Tier) | `~$0.01` | **`$0.00`** | **`$0.00 – $0.05`** | Flood without throttling (`BurstLimit: 200` set in `scale.yml`) | Keep disabled in Config A unless demonstrating Config B |
| **Amazon DynamoDB** | `busgo-events` (`PAY_PER_REQUEST`, GSI + TTL) | `~10k` WCU/RCU eq., `< 0.1 GB` | **Always Free:** `25 GB` storage + `25 WCU/25 RCU` equiv. | `~$0.02` | **`$0.00`** | **`~$0.02`** | Large unpurged table scan or disabled TTL | Verify `ttlEpoch` `ENABLED`; delete table only if tearing down |
| **Amazon SQS + DLQs** | 2 queues + 2 DLQs | `~50k` requests | **Always Free:** `1M` requests/mo | `$0.00` | **`$0.00`** | **`$0.00`** | Short `WaitTimeSeconds=0` aggressive tight-loop polling (`1M+` empty polls = `$0.40/M`) | Worker uses long-poll `WaitTimeSeconds=2..20` & `3s` sleep |
| **Amazon SNS** | Notification fan-out topic to SQS (SMS disabled) | `~5k` publishes | **Always Free:** `1M` publishes/mo | `$0.00` | **`$0.00`** | **`$0.00`** | Enabling paid international **SMS** (`$0.05–$0.25+/SMS`!) | SMS hard-disabled (`smsSkippedByCostGuard: true`) |
| **Amazon SES** | Transactional auth/booking emails from verified sender | `~500` emails/mo | `$0.10–$0.16 / 1,000` emails (3k Free 12-mo if EC2/new tier rules apply) | `~$0.08` | **`$0.00`** | **`~$0.08`** | Spam/retry loops or large attachments | Rate limit forgot-password + monitor SES bounce metrics |
| **CloudWatch Logs** | Retention = `14 days`, app JSON logs `info` | `~0.2 GB` ingest/mo | **Always Free:** `5 GB` ingestion + `5 GB` archive | `$0.00` | **`$0.00`** | **`$0.00`** | Setting retention `"Never Expire"` or `LOG_LEVEL=debug` | Retention fixed at `14` days; custom CW alarms (`$0.10/alarm` after 10 free) |
| **PostgreSQL Option A (Recommended)** | **Neon Free Plan** (`aws-eu-central-1`, `1 GB`, `100 CU-hrs`) | Pilot load within `100 CU-hrs/mo` | **Permanent `$0` Free Plan** (no overage bill) | `$0.00` | **`$0.00`** | **`$0.00`** *(suspends at 100 CU-h cap)* | 24/7 `LISTEN` socket preventing Neon 5-min auto-suspend | Set `ENABLE_LIVE_UPDATES=false` when testing idle standby, OR upgrade/RDS if 24/7 live pushes needed |
| **PostgreSQL Option B (Alternative)** | **Amazon RDS `db.t4g.micro` Single-AZ** (`20 GB gp3`) | `730 hrs` | `750 hrs/mo + 20 GB` 12-mo RDS Free Tier ONLY | `~$14.20` (`~$0.016/hr` + `20 GB`) | **`$0.00`** *(only if 12-mo Free Tier or credits active!)* | **`~$14.20 – $16.00`** | Enabling Multi-AZ (2x cost) or RDS Proxy (`~$11/mo` min!) | Do NOT deploy unless account credits/Free Tier verified! |

### Configuration A Totals Summary
- **While on Eligible Free Tier / `$100–$200` Free Plan Credits (Option A w/ Neon):** **`$0.00 / month` out-of-pocket** (`~$19.60` gross before Free Tier/credits if outside T4g/Free Tier, absorbed cleanly by credits/Free Tier).
- **After Credits & 12-Month Free Tier Expire (Always-On Pilot with `t3.micro` + Public IPv4 + EBS + Neon Free):** **`~$14.18 / month`** (`t3.micro` `$8.76` + IPv4 `$3.65` + 20 GB EBS `$1.60` + minor S3/ECR/SES/DynamoDB `~$0.17`). Switching to Neon Launch/RDS adds `~$14–$19/mo`.

---

## 2. Optional Configuration B (Scalable Demo — `infrastructure/aws/scale.yml`) Cost Estimate

**Keep DISABLED by default.** When temporarily enabled for a **4-hour scalability demonstration**:

| Resource Added | Rate (`eu-central-1`) | 4-Hour Demo Cost | Full Month If Forgotten Running! |
| --- | --- | --- | --- |
| **Internal Application Load Balancer** | `~$0.0252/hr` + LCUs (`~$0.008/LCU-hr`) | `~$0.15` | **`~$18.50 – $22.00 / month`** |
| **ASG 2nd–3rd `t4g.small` / `t3.micro` EC2 + IPv4** | `2 extra * ~$0.019/hr + IPv4` | `~$0.15 – $0.25` | **`~$20 – $35 / month`** |
| **HTTP API Gateway + VPC Link** | `$1.00 / 1M reqs` | `~$0.01` | **`~$0.10 – $1.00 / month`** |
| **Estimated Total 4-Hour Scaling Demo Cost** | — | **`< $0.50` total** *(covered by credits)* | **Delete stack immediately afterward (`stop-idle-resources.ps1 -ScaleStackName ...`)!** |
