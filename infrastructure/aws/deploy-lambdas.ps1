param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectPrefix,

  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging",
  [string]$RoleArn = "",
  [int]$MemorySizeMb = 256,
  [int]$TimeoutSeconds = 30,
  [switch]$ConfirmRealAws
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmRealAws) {
  throw "Safety guard: pass -ConfirmRealAws explicitly to package and deploy Lambda functions to real AWS."
}
if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: do not run deploy-lambdas.ps1 against LocalStack."
}

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $repoRoot

$accountId = aws --profile $AwsProfile --region $Region sts get-caller-identity --query 'Account' --output text
if (-not $RoleArn) {
  $RoleArn = "arn:aws:iam::${accountId}:role/${ProjectPrefix}-lambda-role"
}

$buildRoot = Join-Path $PSScriptRoot ".build\aws-lambdas"
if (Test-Path $buildRoot) { Remove-Item $buildRoot -Recurse -Force }
New-Item -ItemType Directory -Path $buildRoot -Force | Out-Null

# Stage minimal shared runtime bundle once cleanly (zero devDependencies, zero VPC NAT cost)
$stageDir = Join-Path $buildRoot "stage"
New-Item -ItemType Directory -Path $stageDir -Force | Out-Null
Copy-Item "package.json", "package-lock.json" $stageDir
New-Item -ItemType Directory -Path (Join-Path $stageDir "backend"), (Join-Path $stageDir "frontend"), (Join-Path $stageDir "shared"), (Join-Path $stageDir "lambdas") -Force | Out-Null
Copy-Item "backend\package.json" (Join-Path $stageDir "backend\package.json")
Copy-Item "frontend\package.json" (Join-Path $stageDir "frontend\package.json")
Copy-Item "shared\*" (Join-Path $stageDir "shared") -Recurse
Copy-Item "backend\src" (Join-Path $stageDir "backend\src") -Recurse
Copy-Item "lambdas\*" (Join-Path $stageDir "lambdas") -Recurse -Exclude "Dockerfile","*.zip"

Push-Location $stageDir
npm ci --omit=dev --workspace=backend --workspace=shared --no-audit --no-fund | Out-Null
Pop-Location

$functions = @(
  @{ Name = "cloud-bus-ticket-generator-$ProjectPrefix"; Handler = "lambdas/ticket-generator/index.handler"; Queue = "$ProjectPrefix-booking-queue"; Schedule = $false },
  @{ Name = "cloud-bus-receipt-generator-$ProjectPrefix"; Handler = "lambdas/receipt-generator/index.handler"; Queue = ""; Schedule = $false },
  @{ Name = "cloud-bus-notification-worker-$ProjectPrefix"; Handler = "lambdas/notification-worker/index.handler"; Queue = "$ProjectPrefix-notification-queue"; Schedule = $false },
  @{ Name = "cloud-bus-booking-expiration-$ProjectPrefix"; Handler = "lambdas/booking-expiration/index.handler"; Queue = ""; Schedule = $true },
  @{ Name = "cloud-bus-event-processor-$ProjectPrefix"; Handler = "lambdas/event-processor/index.handler"; Queue = ""; Schedule = $false }
)

$bundleZip = Join-Path $buildRoot "busgo-lambdas-runtime.zip"
Compress-Archive -Path "$stageDir\*" -DestinationPath $bundleZip -Force

foreach ($fn in $functions) {
  $fnName = $fn.Name
  aws --profile $AwsProfile --region $Region logs create-log-group --log-group-name "/aws/lambda/$fnName" 2>$null
  aws --profile $AwsProfile --region $Region logs put-retention-policy --log-group-name "/aws/lambda/$fnName" --retention-in-days 14 | Out-Null

  aws --profile $AwsProfile --region $Region lambda get-function --function-name $fnName 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    Write-Host "==> Creating Lambda $fnName (nodejs22.x, ${MemorySizeMb}MB, timeout=${TimeoutSeconds}s, no provisioned concurrency)..."
    aws --profile $AwsProfile --region $Region lambda create-function `
      --function-name $fnName `
      --runtime nodejs22.x `
      --role $RoleArn `
      --handler $fn.Handler `
      --memory-size $MemorySizeMb `
      --timeout $TimeoutSeconds `
      --zip-file "fileb://$bundleZip" `
      --publish | Out-Null
  } else {
    Write-Host "==> Updating Lambda code & published rollback version for $fnName..."
    aws --profile $AwsProfile --region $Region lambda update-function-code `
      --function-name $fnName `
      --zip-file "fileb://$bundleZip" `
      --publish | Out-Null
    aws --profile $AwsProfile --region $Region lambda update-function-configuration `
      --function-name $fnName `
      --handler $fn.Handler `
      --memory-size $MemorySizeMb `
      --timeout $TimeoutSeconds | Out-Null
  }

  if ($fn.Queue) {
    $qUrl = aws --profile $AwsProfile --region $Region sqs get-queue-url --queue-name $fn.Queue --query 'QueueUrl' --output text
    $qArn = aws --profile $AwsProfile --region $Region sqs get-queue-attributes --queue-url $qUrl --attribute-names QueueArn --query 'Attributes.QueueArn' --output text
    $existingEsms = aws --profile $AwsProfile --region $Region lambda list-event-source-mappings --function-name $fnName --event-source-arn $qArn --query 'EventSourceMappings | length(@)' --output text
    if ($existingEsms -eq "0") {
      aws --profile $AwsProfile --region $Region lambda create-event-source-mapping `
        --function-name $fnName `
        --event-source-arn $qArn `
        --batch-size 5 `
        --enabled | Out-Null
      Write-Host "    Attached SQS trigger: $($fn.Queue)"
    }
  }

  if ($fn.Schedule) {
    $ruleName = "$ProjectPrefix-expire-bookings-5m"
    $ruleArn = aws --profile $AwsProfile --region $Region events put-rule --name $ruleName --schedule-expression "rate(5 minutes)" --state ENABLED --query 'RuleArn' --output text
    $fnArn = aws --profile $AwsProfile --region $Region lambda get-function --function-name $fnName --query 'Configuration.FunctionArn' --output text
    aws --profile $AwsProfile --region $Region lambda add-permission --function-name $fnName --statement-id "AllowEventBridge5m" --action "lambda:InvokeFunction" --principal events.amazonaws.com --source-arn $ruleArn 2>$null
    $targetJson = "[{""Id"":""1"",""Arn"":""$fnArn""}]"
    $tFile = New-TemporaryFile; Set-Content -Path $tFile -Value $targetJson -Encoding Ascii
    aws --profile $AwsProfile --region $Region events put-targets --rule $ruleName --targets "file://$tFile" | Out-Null
    Remove-Item $tFile -Force
    Write-Host "    Attached EventBridge 5-min schedule: $ruleName"
  }
}

Remove-Item $buildRoot -Recurse -Force
Write-Host "==> Lambda packaging & deployment complete. Remember to set BOOKING_CONSUMER=lambda and NOTIFICATION_CONSUMER=lambda on EC2 when Lambda SQS triggers are active!"
