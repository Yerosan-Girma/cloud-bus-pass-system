# AWS CLI Production Provisioning (Phase 9)

These scripts replace Terraform with idempotent **AWS CLI** provisioning and teardown for real AWS deployment in Phase 9:

- `provision-aws.ps1`: Creates S3 buckets, DynamoDB table (`PAY_PER_REQUEST`), SQS queues + DLQs, SNS topic + SQS subscription, and ECR repositories (`cloud-bus-pass-backend`, `cloud-bus-pass-frontend`) using AWS CLI.
- `cleanup-aws.ps1`: Deletes the provisioned AWS resources cleanly to protect Free Tier budgets.

> **Safety Guard:** Both scripts require `-ConfirmRealAws` and refuse to run with the `localstack` endpoint or test credentials (`test`). Use `infrastructure/localstack/init.ps1` or `scripts/provision-local-aws.js` for local development.
