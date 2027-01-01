param(
  [Parameter(Mandatory = $true)]
  [string]$InstanceId,

  [Parameter(Mandatory = $true)]
  [string]$ProjectPrefix,

  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging",
  [string]$TargetImageTag = "",
  [string]$LambdaFunctionName = "",
  [string]$LambdaRollbackVersion = "",
  [switch]$ConfirmRealAws
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmRealAws) {
  throw "Safety guard: pass -ConfirmRealAws explicitly to trigger an application container or Lambda rollback."
}
if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: rollback.ps1 targets real EC2/Lambda via SSM."
}

$accountId = aws --profile $AwsProfile --region $Region sts get-caller-identity --query 'Account' --output text
$registry = "$accountId.dkr.ecr.$Region.amazonaws.com"

$tagLine = if ($TargetImageTag) { "ROLLBACK_TAG='$TargetImageTag'" } else { "ROLLBACK_TAG=`$(cat /opt/busgo/.previous_image_tag)" }
$commands = @(
  "set -e",
  "cd /opt/busgo",
  $tagLine,
  "echo `"Rolling back EC2 containers to `$ROLLBACK_TAG (database schema preserved)...`"",
  "aws ecr get-login-password --region $Region | docker login --username AWS --password-stdin $registry",
  "export ECR_BACKEND_IMAGE=${registry}/${ProjectPrefix}-backend:`$ROLLBACK_TAG",
  "export ECR_FRONTEND_IMAGE=${registry}/${ProjectPrefix}-frontend:`$ROLLBACK_TAG",
  "docker compose --env-file .env.production -f docker-compose.prod.yml pull",
  "docker compose --env-file .env.production -f docker-compose.prod.yml up -d --remove-orphans",
  "sleep 5",
  "curl -sf http://127.0.0.1/api/v1/health?strict=true >/dev/null && curl -sf http://127.0.0.1/ >/dev/null",
  "echo `"Rollback healthy on tag `$ROLLBACK_TAG`""
)

$paramsJson = @{ commands = $commands } | ConvertTo-Json -Compress
$pFile = New-TemporaryFile
Set-Content -Path $pFile -Value $paramsJson -Encoding Ascii

Write-Host "==> Dispatching SSM rollback command to EC2 instance $InstanceId..."
$cmdId = aws --profile $AwsProfile --region $Region ssm send-command `
  --instance-ids $InstanceId `
  --document-name "AWS-RunShellScript" `
  --parameters "file://$pFile" `
  --query 'Command.CommandId' --output text
Remove-Item $pFile -Force

Write-Host "    SSM Command ID: $cmdId"
aws --profile $AwsProfile --region $Region ssm wait command-executed --command-id $cmdId --instance-id $InstanceId
aws --profile $AwsProfile --region $Region ssm get-command-invocation --command-id $cmdId --instance-id $InstanceId --query '{Status:Status,Stdout:StandardOutputContent,Stderr:StandardErrorContent}' --output json

if ($LambdaFunctionName -and $LambdaRollbackVersion) {
  Write-Host "==> Repointing Lambda $LambdaFunctionName live alias to version $LambdaRollbackVersion..."
  aws --profile $AwsProfile --region $Region lambda update-alias --function-name $LambdaFunctionName --name live --function-version $LambdaRollbackVersion | Out-Null
}
