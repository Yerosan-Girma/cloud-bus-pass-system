param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectPrefix,

  [Parameter(Mandatory = $true)]
  [string]$TicketBucketName,

  [Parameter(Mandatory = $true)]
  [string]$AssetBucketName,

  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging",
  [switch]$DeleteS3Buckets,
  [switch]$ConfirmRealAws
)

$ErrorActionPreference = "Continue"

if (-not $ConfirmRealAws) {
  throw "Safety guard: pass -ConfirmRealAws explicitly to delete resources on real AWS."
}

if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: do not run cleanup-aws.ps1 against LocalStack."
}

Write-Host "==> Cleaning up AWS resources for prefix '$ProjectPrefix' in $Region..."

foreach ($queue in @("$ProjectPrefix-booking-queue", "$ProjectPrefix-booking-dlq", "$ProjectPrefix-notification-queue", "$ProjectPrefix-notification-dlq")) {
  $qUrl = aws --profile $AwsProfile --region $Region sqs get-queue-url --queue-name $queue --query 'QueueUrl' --output text 2>$null
  if ($LASTEXITCODE -eq 0 -and $qUrl) {
    aws --profile $AwsProfile --region $Region sqs delete-queue --queue-url $qUrl
    Write-Host "Deleted SQS queue: $queue"
  }
}

$topicArn = aws --profile $AwsProfile --region $Region sns list-topics --query "Topics[?ends_with(TopicArn, ':$ProjectPrefix-notifications')].TopicArn | [0]" --output text 2>$null
if ($LASTEXITCODE -eq 0 -and $topicArn -and $topicArn -ne "None") {
  aws --profile $AwsProfile --region $Region sns delete-topic --topic-arn $topicArn
  Write-Host "Deleted SNS topic: $topicArn"
}

aws --profile $AwsProfile --region $Region dynamodb delete-table --table-name "$ProjectPrefix-events" 2>$null
foreach ($repo in @("$ProjectPrefix-backend", "$ProjectPrefix-frontend")) {
  aws --profile $AwsProfile --region $Region ecr delete-repository --repository-name $repo --force 2>$null
}
if ($DeleteS3Buckets) {
  foreach ($bucket in @($TicketBucketName, $AssetBucketName)) {
    aws --profile $AwsProfile --region $Region s3 rb "s3://$bucket" --force 2>$null
    Write-Host "Deleted S3 bucket: $bucket"
  }
} else {
  Write-Host "Preserved S3 buckets ($TicketBucketName, $AssetBucketName). Pass -DeleteS3Buckets explicitly to remove them."
}

Write-Host "==> Cleanup complete. Verify remaining resources in AWS Billing / Tag Editor."
