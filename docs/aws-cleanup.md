# AWS Resource Shutdown, Idle Check & Cost-Protection Runbook

**Safety Rule:** Never run destructive delete scripts blindly against active databases or ticket S3 buckets. Always run read-only inspection first.

---

## 1. Read-Only Cost & Resource Audit (Run Weekly in Windows PowerShell)

Inspect running EC2 instances, unused EBS volumes, unattached Public IPv4/Elastic IPs, RDS instances, NAT/ALB gateways, ECR storage, CloudWatch log bytes, AWS Budgets, Free Tier remaining limits, and Cost Explorer MTD spend:

```powershell
Remove-Item Env:AWS_ENDPOINT_URL -ErrorAction SilentlyContinue
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\check-costs-and-resources.ps1 `
  -Region "eu-central-1" `
  -AwsProfile "buspass-staging"
```

---

## 2. CRITICAL: What Still Charges Even After Stopping EC2 (`ec2 stop-instances`)

Stopping an EC2 instance **only stops hourly vCPU/RAM compute billing**. The following items **continue to incur monthly charges or consume Free Tier hours** even while EC2 is `stopped`:

1. **Attached EBS Volumes (`gp3`):** Billed per provisioned GB-month (`~$0.08–$0.095/GB-mo` if outside `30 GB` 12-mo Free Tier) and EBS snapshots (`>$0.05/GB-mo` beyond `1 GB`).
2. **Associated or Unattached Elastic IPv4 Addresses (`$0.005/hr = ~$3.65/mo`):** While an Elastic IP attached to a *stopped* EC2 instance or sitting *unattached* in your account is NOT covered by active running Free Tier EC2 IPv4 hours, AWS charges `$0.005/hr` continuously until released! *(Ephemeral auto-assigned Public IPv4 on a non-EIP EC2 releases automatically on stop, avoiding IPv4 fees while stopped.)*
3. **Amazon RDS Instances (If Used):** Stopped RDS auto-starts after **7 days** by AWS policy, and RDS storage (`20 GB`) continues billing while stopped!
4. **ECR Repositories & S3 Storage:** Charged per GB-month stored (`ECR` lifecycle keeps <=3 tagged images; `S3` retains tickets).
5. **CloudWatch Logs:** Charged for existing GB ingested (`14-day` retention limits growth).

---

## 3. Safe Idle Cost-Reduction Script (`stop-idle-resources.ps1`)

Preserves PostgreSQL databases and S3 ticket/receipt buckets while stopping compute, deleting optional Config B scaling stacks, releasing idle Elastic IPs, and pruning untagged ECR images:

```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\stop-idle-resources.ps1 `
  -Region "eu-central-1" `
  -AwsProfile "buspass-staging" `
  -StopEc2InstanceId "i-0xxxxxxxxxxxxxxxxx" `
  -ProjectPrefix "busgo-staging" `
  -PruneOldEcrImages `
  -DeleteUnattachedElasticIps `
  -ConfirmRealAws
```

---

## 4. Full Non-Persistent Teardown (`cleanup-aws.ps1`)

Use **ONLY** when permanently decommissioning a disposable staging environment:
```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\aws\cleanup-aws.ps1 `
  -ProjectPrefix "busgo-staging" `
  -TicketBucketName "busgo-staging-tickets-<unique>" `
  -AssetBucketName "busgo-staging-assets-<unique>" `
  -Region "eu-central-1" `
  -AwsProfile "buspass-staging" `
  -ConfirmRealAws
```
*(By default `cleanup-aws.ps1` preserves S3 ticket & asset buckets to protect passenger records; pass `-DeleteS3Buckets` ONLY after backing up or confirming disposal of test objects.)*
