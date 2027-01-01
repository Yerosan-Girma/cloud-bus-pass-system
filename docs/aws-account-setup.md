# AWS Account Setup & Windows PowerShell CLI Guide

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Target Audience:** Windows users deploying BusGo Cloud safely on AWS Free Tier & credit budgets.

---

## 1. AWS Account Registration & Free Plan Selection

1. Open [aws.amazon.com](https://aws.amazon.com/) and choose **Create an AWS Account**.
2. Enter your root email address and choose a clear account name (e.g., `busgo-cloud-account`).
3. **Choose the Account Plan Carefully (Free Plan vs. Paid Plan):**
   - **AWS Free Plan (Recommended while learning/staging):** Provides `$100` immediate sign-up credit plus up to `$100` in activity credits (`$200` total) valid for up to **6 months**, with **built-in spending caps** that block non-free workloads rather than billing overages automatically. Note that Free Plan excludes certain paid-only resources and expires credits after 6 months.
   - **AWS Paid Plan:** Grants full access to all services (EC2 Elastic IPs, unrestricted Load Balancers, custom domain/Route 53, larger instances) and uses the same `$100 + $100` promotional credits first, then bills Pay-As-You-Go automatically once credits or Free Tier allowances expire. **Never upgrade to Paid Plan unintentionally unless you need a resource blocked on Free Plan and have billing alerts active.**
4. Complete identity/phone verification carefully. Keep your payment method verified without launching paid infrastructure yet.

---

## 2. Securing the Root User & Creating an Administrative IAM User

Never deploy day-to-day infrastructure with the Root User account.

1. Sign in as **Root User** -> top-right menu -> **Security credentials**.
2. Under **Multi-factor authentication (MFA)**, click **Assign MFA device** -> **Authenticator app** (e.g., Google Authenticator / Authy / Microsoft Authenticator) and bind it to Root.
3. Under **Account settings** -> **IAM User and Role Access to Billing Information** -> click **Edit** -> **Activate IAM Access** so your IAM administrator can view Billing & Budgets.
4. Open **IAM -> Users -> Create user**:
   - Username: `busgo-admin`
   - Select **Provide user access to the AWS Management Console** (`I want to create an IAM user`)
   - Attach **AdministratorAccess** (or scoped power-user permissions) during initial setup, enable Console MFA on `busgo-admin`, then open **Security credentials -> Create access key -> Command Line Interface (CLI)**.
   - Save the Access Key ID and Secret Access Key safely locally—**never paste them into Git, `.env`, or GitHub Secrets**.

---

## 3. Verifying Account Creation Date, Credits & Remaining Eligibility

Before running ANY deployment script, inspect four pages in the AWS Billing Console:

1. **Account Settings (`Account -> Account settings`):** Check account **Creation Date** and current **Plan** (`Free Plan` vs `Paid Plan`). Do **not** assume legacy 12-month Free Tier eligibility if your account is older than 12 months or under a 6-month Free Plan window.
2. **Credits (`Billing and Cost Management -> Credits`):** Record:
   - Total remaining USD credit balance
   - Credit expiration dates (6-month sign-up credits vs promotional credits)
   - Eligible services listed for each credit code
3. **Free Tier Usage (`Billing and Cost Management -> Free Tier`):** Review month-to-date consumption across *Always Free*, *12-months Free*, and *Trials* (`t4g.small` trial through Dec 31, 2027).
4. **Cost Explorer (`Billing and Cost Management -> Cost Explorer -> Enable Cost Explorer`):** Wait 24h after first enabling to monitor daily/monthly unblended cost vs net cost after credits.

---

## 4. Configuring Separate Windows AWS CLI Profiles

Preserve your existing `localstack` profile cleanly alongside dedicated staging and production profiles so you can **never** confuse LocalStack (`test`/`http://localhost:4566`) with real AWS.

Verify AWS CLI v2 in PowerShell:
```powershell
aws --version
```

Configure the **real AWS profiles** separately:
```powershell
# 1. Staging profile (Frankfurt eu-central-1 recommended)
aws configure --profile buspass-staging
# AWS Access Key ID: <busgo-admin Access Key>
# AWS Secret Access Key: <busgo-admin Secret Key>
# Default region name: eu-central-1
# Default output format: json

# 2. Production profile (can use dedicated least-privilege IAM user later)
aws configure --profile buspass-production
# Region: eu-central-1 | Format: json

# 3. Verify LocalStack profile stays isolated
aws configure list --profile localstack
```

Verify active identity cleanly BEFORE running any provisioning:
```powershell
# Confirm LocalStack endpoint env var is NOT leaked into your PowerShell session:
Remove-Item Env:AWS_ENDPOINT_URL -ErrorAction SilentlyContinue

aws sts get-caller-identity --profile buspass-staging
```

---

## 5. AWS Budgets, Free Tier Alerts & Billing Preferences

1. Open **Billing and Cost Management -> Billing preferences -> Alert preferences -> Edit**:
   - Check **Receive AWS Free Tier alerts** (triggers email automatically at **85%** of any Free Tier allowance) -> enter your email.
   - Check **Receive CloudWatch billing alerts** -> save.
2. Open **Billing and Cost Management -> Budgets -> Create budget**:
   - **Zero Spend Budget** (template): alerts as soon as unblended spend exceeds `$0.01` outside Free Tier.
   - **Monthly Cost Budgets** (also automated in `infrastructure/aws/provision-aws.ps1 -AlertEmail you@example.com`):
     - `$1.00` Actual + Forecasted
     - `$3.00` Actual + Forecasted
     - `$5.00` Actual + Forecasted
   - **Credit Consumption Monitoring:** Under **Budgets -> Filter -> Charge Type -> Exclude Credits / Credit** (or monitor credit depletion in **Credits**), create alerts when **80%** and **95%** of available promotional credits are used.
   > **CRITICAL:** AWS Budgets send **email/SNS notifications only**—they do **not** automatically stop EC2 instances or block billable API requests unless you attach automated Budget Actions or shut down resources yourself.
