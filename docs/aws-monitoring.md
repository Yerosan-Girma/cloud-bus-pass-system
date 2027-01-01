# Cost-Conscious Monitoring & Optional Scaling Demonstration

**Systems Covered:** Docker logs, CloudWatch Logs (`14`-day retention), SQS DLQs, Application Health Endpoints, Optional Config B Auto Scaling ([`infrastructure/aws/scale.yml`](../infrastructure/aws/scale.yml)).

---

## 1. Zero/Low-Cost Baseline Monitoring (Configuration A)

| Signal | Where To Monitor | Free Tier Cap & Guardrail |
| --- | --- | --- |
| **API & DB Availability** | `GET /api/v1/health?strict=true` (`200` vs `503`) + Admin UI `/admin/monitoring` | Built-in (`$0/mo`) |
| **Container CPU / RAM / Disk on EC2** | SSM session: `docker stats --no-stream` + `df -h` | `$0/mo` (no costly custom detailed metrics) |
| **Docker Logs Disk Usage** | `/etc/docker/daemon.json` + `docker-compose.prod.yml` `max-size: 10m`, `max-file: 3` | Prevents EBS volume fill |
| **Application & Lambda Logs** | CloudWatch Log Group `/aws/cloud-bus-pass/<prefix>` + `/aws/lambda/cloud-bus-*` | Retention locked at **`14 days`** (`5 GB/mo` Always Free; never `"Never Expire"`) |
| **Queue Backlog & DLQ Errors** | `/admin/monitoring` (`sqs` queue & DLQ message counts + `OutboxRelay` `FAILED` rows) | First `10` CloudWatch standard alarms free/mo (`scale.yml` defines `QueueDelay` & `Undelivered`) |
| **Payment & Worker Errors** | Express Winston JSON logs (`redactFormat` active) + `payments` (`FAILED`) & `transactional_outbox_events` (`FAILED`) | Inspect via Admin Portal `/admin/payments` & `/admin/monitoring` |

*(Do NOT enable 1-minute CloudWatch Enhanced Monitoring or paid third-party APM agents on Free Tier accounts.)*

---

## 2. Optional Controlled Auto Scaling Demonstration (Configuration B)

> **WARNING:** Keep Configuration B **DISABLED (`0` resources deployed)** by default. Only execute this demonstration after explicit budget approval (`estimated < $0.50 for a 4-hour demo`), and **delete the CloudFormation stack immediately afterward** so the ALB (~`$18–$22/mo`) and extra EC2 instances do not accumulate monthly charges.

### Execution Sequence (Once Approved)
1. **Verify Baseline:** Confirm single Configuration A EC2 instance is running cleanly.
2. **Prepare Private Launch Template (`<prefix>-api-lt`)**: Amazon Linux 2023 + `ec2-bootstrap.sh` pulling ECR `backend:latest` with port `5000` exposed inside VPC.
3. **Deploy [`infrastructure/aws/scale.yml`](../infrastructure/aws/scale.yml):**
   ```powershell
   aws --profile buspass-staging --region eu-central-1 cloudformation deploy `
     --stack-name busgo-scale-demo `
     --template-file .\infrastructure\aws\scale.yml `
     --parameter-overrides `
       Vpc=<VPC_ID> `
       PrivateSubnets=<SUBNET_1>,<SUBNET_2> `
       ApiLaunchTemplate=<LAUNCH_TEMPLATE_ID> `
       VersionNumber=1 `
       ApiSecurityGroup=<API_SG_ID> `
       BookingQueue=busgo-staging-booking-queue `
       BookingDeadLetterQueue=busgo-staging-booking-dlq `
       OperationsTopic=<SNS_TOPIC_ARN>
   ```
4. **Generate Controlled Staging Traffic (`k6`):** Run [`tests/load/bus-pass-load-test.js`](../tests/load/bus-pass-load-test.js) (`LOAD_PROFILE=staged`) targeting the API Gateway output URL (`ApiBase`).
5. **Observe Scale-Out & Availability:** Watch EC2 Auto Scaling group `busgo-scale-demo-Fleet` increase desired capacity above `2` when CPU crosses `55%` target tracking while `GET /api/v1/health?strict=true` stays `200`.
6. **Observe Scale-In:** Stop `k6`; verify ASG cools down back to `MinSize=2`.
7. **IMMEDIATE TEARDOWN (Mandatory Cost Protection):**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\stop-idle-resources.ps1 `
     -Region "eu-central-1" `
     -AwsProfile "buspass-staging" `
     -ScaleStackName "busgo-scale-demo" `
     -ConfirmRealAws
   ```
