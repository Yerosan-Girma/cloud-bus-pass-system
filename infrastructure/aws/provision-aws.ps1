param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectPrefix,

  [Parameter(Mandatory = $true)]
  [string]$TicketBucketName,

  [Parameter(Mandatory = $true)]
  [string]$AssetBucketName,

  [string]$Region = "us-east-1",
  [string]$AwsProfile = "default",
  [string]$AlertEmail = "",
  [int]$MonthlyBudgetUsd = 5,
  [switch]$ConfirmRealAws
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmRealAws) {
  throw "Safety guard: pass -ConfirmRealAws explicitly to provision resources on real AWS. For LocalStack use infrastructure/localstack/init.ps1."
}

if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: unset AWS_ENDPOINT_URL and do not use the 'localstack' profile when deploying to real AWS."
}

function Invoke-Aws {
  param([string[]]$Args)
  aws --profile $AwsProfile --region $Region @Args
  if ($LASTEXITCODE -ne 0) {
    throw "AWS CLI command failed: aws $($Args -join ' ')"
  }
}

Write-Host "==> Verifying AWS caller identity..."
Invoke-Aws @("sts", "get-caller-identity")

Write-Host "==> Ensuring S3 buckets ($TicketBucketName, $AssetBucketName)..."
foreach ($bucket in @($TicketBucketName, $AssetBucketName)) {
  aws --profile $AwsProfile --region $Region s3api head-bucket --bucket $bucket 2>$null
  if ($LASTEXITCODE -ne 0) {
    if ($Region -eq "us-east-1") {
      Invoke-Aws @("s3api", "create-bucket", "--bucket", $bucket)
    } else {
      Invoke-Aws @("s3api", "create-bucket", "--bucket", $bucket, "--create-bucket-configuration", "LocationConstraint=$Region")
    }
  }
}

Invoke-Aws @(
  "s3api", "put-public-access-block",
  "--bucket", $TicketBucketName,
  "--public-access-block-configuration", "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"
)

Write-Host "==> Ensuring ECR repositories for backend & frontend containers..."
foreach ($repo in @("$ProjectPrefix-backend", "$ProjectPrefix-frontend")) {
  aws --profile $AwsProfile --region $Region ecr describe-repositories --repository-names $repo 2>$null
  if ($LASTEXITCODE -ne 0) {
    Invoke-Aws @("ecr", "create-repository", "--repository-name", $repo, "--image-scanning-configuration", "scanOnPush=true")
  }
}

$ddbTable = "$ProjectPrefix-events"
Write-Host "==> Ensuring DynamoDB table ($ddbTable)..."
aws --profile $AwsProfile --region $Region dynamodb describe-table --table-name $ddbTable 2>$null
if ($LASTEXITCODE -ne 0) {
  Invoke-Aws @(
    "dynamodb", "create-table",
    "--table-name", $ddbTable,
    "--attribute-definitions",
    "AttributeName=pk,AttributeType=S",
    "AttributeName=sk,AttributeType=S",
    "AttributeName=eventType,AttributeType=S",
    "AttributeName=occurredAt,AttributeType=S",
    "--key-schema", "AttributeName=pk,KeyType=HASH", "AttributeName=sk,KeyType=RANGE",
    "--billing-mode", "PAY_PER_REQUEST",
    "--global-secondary-indexes",
    '[{"IndexName":"eventType-occurredAt-index","KeySchema":[{"AttributeName":"eventType","KeyType":"HASH"},{"AttributeName":"occurredAt","KeyType":"RANGE"}],"Projection":{"ProjectionType":"ALL"}}]'
  )
}
Invoke-Aws @(
  "dynamodb", "update-time-to-live",
  "--table-name", $ddbTable,
  "--time-to-live-specification", "Enabled=true,AttributeName=ttlEpoch"
)

Write-Host "==> Ensuring SQS queues, DLQs, RedrivePolicy, and SNS topic..."
$bookingDlqUrl = aws --profile $AwsProfile --region $Region sqs create-queue --queue-name "$ProjectPrefix-booking-dlq" --query 'QueueUrl' --output text
$bookingDlqArn = aws --profile $AwsProfile --region $Region sqs get-queue-attributes --queue-url $bookingDlqUrl --attribute-names QueueArn --query 'Attributes.QueueArn' --output text
$bookingQueueUrl = aws --profile $AwsProfile --region $Region sqs create-queue --queue-name "$ProjectPrefix-booking-queue" --query 'QueueUrl' --output text
$bookingRedrive = (@{ RedrivePolicy = (@{ deadLetterTargetArn = $bookingDlqArn; maxReceiveCount = "3" } | ConvertTo-Json -Compress) } | ConvertTo-Json -Compress)
$bookingAttrsFile = New-TemporaryFile
Set-Content -Path $bookingAttrsFile -Value $bookingRedrive -Encoding Ascii
Invoke-Aws @("sqs", "set-queue-attributes", "--queue-url", $bookingQueueUrl, "--attributes", "file://$bookingAttrsFile")
Remove-Item $bookingAttrsFile -Force

$notifDlqUrl = aws --profile $AwsProfile --region $Region sqs create-queue --queue-name "$ProjectPrefix-notification-dlq" --query 'QueueUrl' --output text
$notifDlqArn = aws --profile $AwsProfile --region $Region sqs get-queue-attributes --queue-url $notifDlqUrl --attribute-names QueueArn --query 'Attributes.QueueArn' --output text
$notifQueueUrl = aws --profile $AwsProfile --region $Region sqs create-queue --queue-name "$ProjectPrefix-notification-queue" --query 'QueueUrl' --output text
$notifQueueArn = aws --profile $AwsProfile --region $Region sqs get-queue-attributes --queue-url $notifQueueUrl --attribute-names QueueArn --query 'Attributes.QueueArn' --output text

$topicArn = aws --profile $AwsProfile --region $Region sns create-topic --name "$ProjectPrefix-notifications" --query 'TopicArn' --output text

$notifPolicy = @{
  Version = "2012-10-17"
  Statement = @(
    @{
      Sid = "AllowSNSTopicSendMessage"
      Effect = "Allow"
      Principal = @{ Service = "sns.amazonaws.com" }
      Action = "sqs:SendMessage"
      Resource = $notifQueueArn
      Condition = @{ ArnEquals = @{ "aws:SourceArn" = $topicArn } }
    }
  )
} | ConvertTo-Json -Depth 6 -Compress

$notifAttrs = @{
  RedrivePolicy = (@{ deadLetterTargetArn = $notifDlqArn; maxReceiveCount = "3" } | ConvertTo-Json -Compress)
  Policy = $notifPolicy
} | ConvertTo-Json -Compress

$notifAttrsFile = New-TemporaryFile
Set-Content -Path $notifAttrsFile -Value $notifAttrs -Encoding Ascii
Invoke-Aws @("sqs", "set-queue-attributes", "--queue-url", $notifQueueUrl, "--attributes", "file://$notifAttrsFile")
Remove-Item $notifAttrsFile -Force

Invoke-Aws @("sns", "subscribe", "--topic-arn", $topicArn, "--protocol", "sqs", "--notification-endpoint", $notifQueueArn, "--attributes", "RawMessageDelivery=true")

Write-Host "==> Configuring S3 lifecycle expiration rule for temporary exports..."
$lifecycleJson = @{
  Rules = @(
    @{
      ID = "expire-temp-exports-30d"
      Filter = @{ Prefix = "exports/" }
      Status = "Enabled"
      Expiration = @{ Days = 30 }
    }
  )
} | ConvertTo-Json -Depth 6 -Compress
$lifecycleFile = New-TemporaryFile
Set-Content -Path $lifecycleFile -Value $lifecycleJson -Encoding Ascii
Invoke-Aws @("s3api", "put-bucket-lifecycle-configuration", "--bucket", $TicketBucketName, "--lifecycle-configuration", "file://$lifecycleFile")
Remove-Item $lifecycleFile -Force

$logGroup = "/aws/cloud-bus-pass/$ProjectPrefix"
Write-Host "==> Ensuring CloudWatch log group ($logGroup) with 14-day retention..."
aws --profile $AwsProfile --region $Region logs create-log-group --log-group-name $logGroup 2>$null
Invoke-Aws @("logs", "put-retention-policy", "--log-group-name", $logGroup, "--retention-in-days", "14")

if ($AlertEmail) {
  $accountId = aws --profile $AwsProfile --region $Region sts get-caller-identity --query 'Account' --output text
  Write-Host "==> Configuring AWS Budget alert (USD $MonthlyBudgetUsd -> $AlertEmail)..."
  $budgetJson = @{
    BudgetName = "$ProjectPrefix-monthly-cap"
    BudgetLimit = @{ Amount = "$MonthlyBudgetUsd"; Unit = "USD" }
    TimeUnit = "MONTHLY"
    BudgetType = "COST"
  } | ConvertTo-Json -Compress
  $notifBudgetJson = @(
    @{
      Notification = @{
        NotificationType = "ACTUAL"
        ComparisonOperator = "GREATER_THAN"
        Threshold = 80
        ThresholdType = "PERCENTAGE"
      }
      Subscribers = @(
        @{ SubscriptionType = "EMAIL"; Address = $AlertEmail }
      )
    }
  ) | ConvertTo-Json -Depth 6 -Compress
  $bFile = New-TemporaryFile
  $nFile = New-TemporaryFile
  Set-Content -Path $bFile -Value $budgetJson -Encoding Ascii
  Set-Content -Path $nFile -Value $notifBudgetJson -Encoding Ascii
  aws --profile $AwsProfile --region $Region budgets create-budget --account-id $accountId --budget "file://$bFile" --notifications-with-subscribers "file://$nFile" 2>$null
  Remove-Item $bFile, $nFile -Force
}

Write-Host "==> AWS CLI Phase 9 core infrastructure provisioned successfully."
Write-Host "    Ticket Bucket: $TicketBucketName (Lifecycle: 30d exports)"
Write-Host "    Asset Bucket : $AssetBucketName"
Write-Host "    DynamoDB     : $ddbTable"
Write-Host "    Booking SQS  : $bookingQueueUrl (DLQ: $bookingDlqArn)"
Write-Host "    Notif SQS    : $notifQueueUrl (DLQ: $notifDlqArn)"
Write-Host "    SNS Topic    : $topicArn"
Write-Host "    CloudWatch   : $logGroup (14-day retention)"
