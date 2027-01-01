# IAM Least-Privilege Roles, OIDC & Security Group Setup

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Policy Templates:** [`infrastructure/aws/iam/`](../infrastructure/aws/iam/)

---

## 1. Least-Privilege Policy Templates Included

Never attach `AdministratorAccess` to EC2 instances, Lambdas, or GitHub Actions CI/CD roles. Each workload has a dedicated JSON policy scoped strictly to `${PROJECT_PREFIX}`, `${AWS_REGION}`, and `${AWS_ACCOUNT_ID}`:

| Identity / Role | Policy File | Allowed AWS Actions (Scoped) | Notes |
| --- | --- | --- | --- |
| **EC2 Instance Profile (`<prefix>-ec2-profile`)** | [`ec2-instance-policy.json`](../infrastructure/aws/iam/ec2-instance-policy.json) + `AmazonSSMManagedInstanceCore` + `AmazonEC2ContainerRegistryReadOnly` | S3 `Get/Put/Delete/List` on ticket/asset buckets, DynamoDB table + index CRUD/Query, SQS queues/DLQs, SNS `Publish` on topic ONLY, SES `SendEmail`, CloudWatch Logs app group ONLY, SSM `/busgo/<prefix>/*` reads | Eliminates SSH port 22 via SSM Session Manager and eliminates static IAM keys on EC2 |
| **Lambda Execution Role (`<prefix>-lambda-role`)** | [`lambda-execution-policy.json`](../infrastructure/aws/iam/lambda-execution-policy.json) | CloudWatch `/aws/lambda/cloud-bus-*` logs, S3 ticket bucket read/write, DynamoDB writes, SQS `Receive/Delete/ChangeVisibility`, SNS `Publish`, SES `SendEmail` | Runs outside VPC (no expensive NAT Gateway required) |
| **GitHub Actions OIDC Deploy Role** | [`github-oidc-trust-policy.json`](../infrastructure/aws/iam/github-oidc-trust-policy.json) + [`github-actions-deploy-policy.json`](../infrastructure/aws/iam/github-actions-deploy-policy.json) | Temporary STS tokens via GitHub OIDC ONLY from `Yerosan-Girma/cloud-bus-pass-system` (`main`, `develop`, `staging`, `production` envs); ECR push/pull; Lambda `UpdateFunctionCode`; SSM `SendCommand` restricted to EC2 instances tagged **`BusGoDeploy=true`** | **Zero long-lived AWS keys in GitHub Secrets** |

---

## 2. Setting Up GitHub Actions OIDC Identity Provider (PowerShell)

Run once from your `busgo-admin` Windows AWS CLI profile after substituting your real `<ACCOUNT_ID>` and `<PREFIX>`:

```powershell
# 1. Create GitHub OIDC provider in IAM (once per AWS account)
aws --profile buspass-staging iam create-open-id-connect-provider `
  --url https://token.actions.githubusercontent.com `
  --client-id-list sts.amazonaws.com `
  --thumbprint-list 6938fd4d98bab03faadb97b34396831e3780aea1

# 2. Render trust & deploy policies with your account ID / region / prefix, then attach to role:
$acct = aws --profile buspass-staging sts get-caller-identity --query Account --output text
$trust = (Get-Content .\infrastructure\aws\iam\github-oidc-trust-policy.json -Raw).Replace('${AWS_ACCOUNT_ID}', $acct)
Set-Content .\github-trust-rendered.json $trust -Encoding Ascii
aws --profile buspass-staging iam create-role `
  --role-name busgo-github-deploy-role `
  --assume-role-policy-document file://github-trust-rendered.json

$perm = (Get-Content .\infrastructure\aws\iam\github-actions-deploy-policy.json -Raw).Replace('${AWS_ACCOUNT_ID}', $acct).Replace('${AWS_REGION}', 'eu-central-1').Replace('${PROJECT_PREFIX}', 'busgo-staging')
Set-Content .\github-perm-rendered.json $perm -Encoding Ascii
aws --profile buspass-staging iam put-role-policy `
  --role-name busgo-github-deploy-role `
  --policy-name busgo-github-deploy-inline `
  --policy-document file://github-perm-rendered.json
Remove-Item .\github-trust-rendered.json, .\github-perm-rendered.json -Force
```

---

## 3. EC2 Security Group & Port Exposure Rules

`provision-aws.ps1 -CreateSecurityGroup` configures inbound rules strictly to **HTTP `80` and HTTPS `443`** (`0.0.0.0/0` or restricted cleanly to CloudFront managed prefix list if fronted by CloudFront):
- **Closed to the Internet (Never Expose Publicly):**
  - SSH Port `22` (use **AWS Systems Manager -> Session Manager** directly in browser or `aws ssm start-session --profile buspass-staging --target <EC2_ID>`)
  - PostgreSQL `5432`
  - Express API `5000` (reachable only internally on Docker bridge `bus-pass-prod-net` behind Nginx!)
  - Vite `5173` / LocalStack `4566` / Docker daemon ports `2375`–`2376`
