param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectPrefix,

  [Parameter(Mandatory = $true)]
  [string]$TicketBucketName,

  [Parameter(Mandatory = $true)]
  [string]$AssetBucketName,

  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging",
  [string]$AlertEmail = "",
  [int]$MonthlyBudgetUsd = 5,
  [string]$AllowedCorsOrigin = "*",
  [string]$VpcId = "",
  [switch]$CreateIamRoles,
  [switch]$CreateSecurityGroup,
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
$accountId = aws --profile $AwsProfile --region $Region sts get-caller-identity --query 'Account' --output text
if ($LASTEXITCODE -ne 0 -or -not $accountId) {
  throw "Failed to verify AWS caller identity for profile '$AwsProfile'."
}
Write-Host "    Account: $accountId | Region: $Region | Profile: $AwsProfile"

Write-Host "==> Ensuring S3 buckets ($TicketBucketName, $AssetBucketName) with encryption & public access block..."
foreach ($bucket in @($TicketBucketName, $AssetBucketName)) {
  aws --profile $AwsProfile --region $Region s3api head-bucket --bucket $bucket 2>$null
  if ($LASTEXITCODE -ne 0) {
    if ($Region -eq "us-east-1") {
      Invoke-Aws @("s3api", "create-bucket", "--bucket", $bucket)
    } else {
      Invoke-Aws @("s3api", "create-bucket", "--bucket", $bucket, "--create-bucket-configuration", "LocationConstraint=$Region")
    }
  }

  Invoke-Aws @(
    "s3api", "put-public-access-block",
    "--bucket", $bucket,
    "--public-access-block-configuration", "BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true"
  )

  $encJson = '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"}}]}'
  $encFile = New-TemporaryFile
  Set-Content -Path $encFile -Value $encJson -Encoding Ascii
  Invoke-Aws @("s3api", "put-bucket-encryption", "--bucket", $bucket, "--server-side-encryption-configuration", "file://$encFile")
  Remove-Item $encFile -Force
}

$corsJson = @{
  CORSRules = @(
    @{
      AllowedHeaders = @("*")
      AllowedMethods = @("GET", "HEAD")
      AllowedOrigins = @($AllowedCorsOrigin)
      MaxAgeSeconds = 3000
    }
  )
} | ConvertTo-Json -Depth 5 -Compress
$corsFile = New-TemporaryFile
Set-Content -Path $corsFile -Value $corsJson -Encoding Ascii
Invoke-Aws @("s3api", "put-bucket-cors", "--bucket", $AssetBucketName, "--cors-configuration", "file://$corsFile")
Remove-Item $corsFile -Force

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

Write-Host "==> Ensuring ECR repositories with image retention lifecycle policy (keep last 3 images)..."
$ecrPolicyJson = @{
  rules = @(
    @{
      rulePriority = 1
      description = "Expire untagged images after 1 day"
      selection = @{ tagStatus = "untagged"; countType = "sinceImagePushed"; countUnit = "days"; countNumber = 1 }
      action = @{ type = "expire" }
    },
    @{
      rulePriority = 2
      description = "Keep at most 3 recent tagged release images to stay within Free Tier"
      selection = @{ tagStatus = "any"; countType = "imageCountMoreThan"; countNumber = 3 }
      action = @{ type = "expire" }
    }
  )
} | ConvertTo-Json -Depth 6 -Compress
$ecrPolicyFile = New-TemporaryFile
Set-Content -Path $ecrPolicyFile -Value $ecrPolicyJson -Encoding Ascii

foreach ($repo in @("$ProjectPrefix-backend", "$ProjectPrefix-frontend")) {
  aws --profile $AwsProfile --region $Region ecr describe-repositories --repository-names $repo 2>$null
  if ($LASTEXITCODE -ne 0) {
    Invoke-Aws @("ecr", "create-repository", "--repository-name", $repo, "--image-scanning-configuration", "scanOnPush=true")
  }
  Invoke-Aws @("ecr", "put-lifecycle-policy", "--repository-name", $repo, "--lifecycle-policy-text", "file://$ecrPolicyFile")
}
Remove-Item $ecrPolicyFile -Force

$ddbTable = "$ProjectPrefix-events"
Write-Host "==> Ensuring DynamoDB table ($ddbTable, PAY_PER_REQUEST + TTL)..."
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

Write-Host "==> Ensuring SQS queues, DLQs (maxReceiveCount=3), and SNS topic..."
$bookingDlqUrl = aws --profile $AwsProfile --region $Region sqs create-queue --queue-name "$ProjectPrefix-booking-dlq" --query 'QueueUrl' --output text
$bookingDlqArn = aws --profile $AwsProfile --region $Region sqs get-queue-attributes --queue-url $bookingDlqUrl --attribute-names QueueArn --query 'Attributes.QueueArn' --output text
$bookingQueueUrl = aws --profile $AwsProfile --region $Region sqs create-queue --queue-name "$ProjectPrefix-booking-queue" --query 'QueueUrl' --output text
$bookingRedrive = (@{ RedrivePolicy = (@{ deadLetterTargetArn = $bookingDlqArn; maxReceiveCount = "3" } | ConvertTo-Json -Compress); VisibilityTimeout = "60"; MessageRetentionPeriod = "345600" } | ConvertTo-Json -Compress)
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
  VisibilityTimeout = "60"
  MessageRetentionPeriod = "345600"
} | ConvertTo-Json -Compress

$notifAttrsFile = New-TemporaryFile
Set-Content -Path $notifAttrsFile -Value $notifAttrs -Encoding Ascii
Invoke-Aws @("sqs", "set-queue-attributes", "--queue-url", $notifQueueUrl, "--attributes", "file://$notifAttrsFile")
Remove-Item $notifAttrsFile -Force

Invoke-Aws @("sns", "subscribe", "--topic-arn", $topicArn, "--protocol", "sqs", "--notification-endpoint", $notifQueueArn, "--attributes", "RawMessageDelivery=true")

$logGroup = "/aws/cloud-bus-pass/$ProjectPrefix"
Write-Host "==> Ensuring CloudWatch log group ($logGroup) with 14-day retention..."
aws --profile $AwsProfile --region $Region logs create-log-group --log-group-name $logGroup 2>$null
Invoke-Aws @("logs", "put-retention-policy", "--log-group-name", $logGroup, "--retention-in-days", "14")

if ($CreateIamRoles) {
  Write-Host "==> Ensuring least-privilege EC2 & Lambda IAM roles..."
  $ec2Role = "$ProjectPrefix-ec2-role"
  $lambdaRole = "$ProjectPrefix-lambda-role"
  $iamDir = Join-Path $PSScriptRoot "iam"

  aws --profile $AwsProfile iam get-role --role-name $ec2Role 2>$null
  if ($LASTEXITCODE -ne 0) {
    $ec2Trust = '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
    $t1 = New-TemporaryFile; Set-Content $t1 $ec2Trust -Encoding Ascii
    Invoke-Aws @("iam", "create-role", "--role-name", $ec2Role, "--assume-role-policy-document", "file://$t1")
    Remove-Item $t1 -Force
    Invoke-Aws @("iam", "attach-role-policy", "--role-name", $ec2Role, "--policy-arn", "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore")
    Invoke-Aws @("iam", "attach-role-policy", "--role-name", $ec2Role, "--policy-arn", "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly")
    aws --profile $AwsProfile iam create-instance-profile --instance-profile-name "$ProjectPrefix-ec2-profile" 2>$null
    aws --profile $AwsProfile iam add-role-to-instance-profile --instance-profile-name "$ProjectPrefix-ec2-profile" --role-name $ec2Role 2>$null
  }
  $ec2Doc = (Get-Content (Join-Path $iamDir "ec2-instance-policy.json") -Raw).Replace('${AWS_REGION}', $Region).Replace('${AWS_ACCOUNT_ID}', $accountId).Replace('${PROJECT_PREFIX}', $ProjectPrefix).Replace('${TICKET_BUCKET}', $TicketBucketName).Replace('${ASSET_BUCKET}', $AssetBucketName)
  $p1 = New-TemporaryFile; Set-Content $p1 $ec2Doc -Encoding Ascii
  Invoke-Aws @("iam", "put-role-policy", "--role-name", $ec2Role, "--policy-name", "$ProjectPrefix-ec2-inline", "--policy-document", "file://$p1")
  Remove-Item $p1 -Force

  aws --profile $AwsProfile iam get-role --role-name $lambdaRole 2>$null
  if ($LASTEXITCODE -ne 0) {
    $lTrust = '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"lambda.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
    $t2 = New-TemporaryFile; Set-Content $t2 $lTrust -Encoding Ascii
    Invoke-Aws @("iam", "create-role", "--role-name", $lambdaRole, "--assume-role-policy-document", "file://$t2")
    Remove-Item $t2 -Force
  }
  $lDoc = (Get-Content (Join-Path $iamDir "lambda-execution-policy.json") -Raw).Replace('${AWS_REGION}', $Region).Replace('${AWS_ACCOUNT_ID}', $accountId).Replace('${PROJECT_PREFIX}', $ProjectPrefix).Replace('${TICKET_BUCKET}', $TicketBucketName)
  $p2 = New-TemporaryFile; Set-Content $p2 $lDoc -Encoding Ascii
  Invoke-Aws @("iam", "put-role-policy", "--role-name", $lambdaRole, "--policy-name", "$ProjectPrefix-lambda-inline", "--policy-document", "file://$p2")
  Remove-Item $p2 -Force
}

if ($CreateSecurityGroup) {
  $targetVpc = if ($VpcId) { $VpcId } else { aws --profile $AwsProfile --region $Region ec2 describe-vpcs --filters "Name=isDefault,Values=true" --query 'Vpcs[0].VpcId' --output text }
  if (-not $targetVpc -or $targetVpc -eq "None") { throw "No VPC found for security group creation. Pass -VpcId explicitly." }
  $sgName = "$ProjectPrefix-web-sg"
  $sgId = aws --profile $AwsProfile --region $Region ec2 describe-security-groups --filters "Name=group-name,Values=$sgName" "Name=vpc-id,Values=$targetVpc" --query 'SecurityGroups[0].GroupId' --output text
  if (-not $sgId -or $sgId -eq "None") {
    $sgId = aws --profile $AwsProfile --region $Region ec2 create-security-group --group-name $sgName --description "BusGo web traffic only (80/443); SSM replaces public SSH" --vpc-id $targetVpc --query 'GroupId' --output text
    foreach ($port in @(80, 443)) {
      Invoke-Aws @("ec2", "authorize-security-group-ingress", "--group-id", $sgId, "--protocol", "tcp", "--port", "$port", "--cidr", "0.0.0.0/0")
    }
  }
  Write-Host "    Security Group: $sgId (Ports 80 & 443 ONLY; 22/5000/5432 closed)"
}

if ($AlertEmail) {
  Write-Host "==> Configuring AWS Budgets cost notifications ($1, $3, $5 actual + forecasted -> $AlertEmail)..."
  $budgets = @(
    @{ Name = "$ProjectPrefix-alert-1usd"; Amount = "1" },
    @{ Name = "$ProjectPrefix-alert-3usd"; Amount = "3" },
    @{ Name = "$ProjectPrefix-monthly-cap-${MonthlyBudgetUsd}usd"; Amount = "$MonthlyBudgetUsd" }
  )
  foreach ($b in $budgets) {
    $budgetJson = @{ BudgetName = $b.Name; BudgetLimit = @{ Amount = $b.Amount; Unit = "USD" }; TimeUnit = "MONTHLY"; BudgetType = "COST" } | ConvertTo-Json -Compress
    $notifBudgetJson = @(
      @{ Notification = @{ NotificationType = "ACTUAL"; ComparisonOperator = "GREATER_THAN"; Threshold = 100; ThresholdType = "PERCENTAGE" }; Subscribers = @(@{ SubscriptionType = "EMAIL"; Address = $AlertEmail }) },
      @{ Notification = @{ NotificationType = "FORECASTED"; ComparisonOperator = "GREATER_THAN"; Threshold = 100; ThresholdType = "PERCENTAGE" }; Subscribers = @(@{ SubscriptionType = "EMAIL"; Address = $AlertEmail }) }
    ) | ConvertTo-Json -Depth 6 -Compress
    $bFile = New-TemporaryFile; $nFile = New-TemporaryFile
    Set-Content -Path $bFile -Value $budgetJson -Encoding Ascii
    Set-Content -Path $nFile -Value $notifBudgetJson -Encoding Ascii
    aws --profile $AwsProfile --region $Region budgets create-budget --account-id $accountId --budget "file://$bFile" --notifications-with-subscribers "file://$nFile" 2>$null
    Remove-Item $bFile, $nFile -Force
  }
}

Write-Host "==> AWS core infrastructure provisioned safely."
Write-Host "    Ticket Bucket: $TicketBucketName (Private + SSE-S3 AES256 + 30d exports lifecycle)"
Write-Host "    Asset Bucket : $AssetBucketName (Private + SSE-S3 AES256 + CORS)"
Write-Host "    DynamoDB     : $ddbTable (PAY_PER_REQUEST + TTL ttlEpoch)"
Write-Host "    Booking SQS  : $bookingQueueUrl (DLQ: $bookingDlqArn)"
Write-Host "    Notif SQS    : $notifQueueUrl (DLQ: $notifDlqArn)"
Write-Host "    SNS Topic    : $topicArn (SMS disabled)"
Write-Host "    CloudWatch   : $logGroup (14-day retention)"
