param(
  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging",
  [string]$StopEc2InstanceId = "",
  [string]$ScaleStackName = "",
  [string]$ProjectPrefix = "",
  [switch]$PruneOldEcrImages,
  [switch]$DeleteUnattachedElasticIps,
  [switch]$ConfirmRealAws
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmRealAws) {
  throw "Safety guard: pass -ConfirmRealAws explicitly to stop or clean optional AWS resources. Preserves databases and S3 documents."
}
if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: never pass 'localstack' profile or AWS_ENDPOINT_URL here."
}

if ($StopEc2InstanceId) {
  Write-Host "==> Stopping EC2 instance $StopEc2InstanceId (EBS storage & Elastic IPs remain attached until released)..."
  aws --profile $AwsProfile --region $Region ec2 stop-instances --instance-ids $StopEc2InstanceId | Out-Null
}

if ($ScaleStackName) {
  Write-Host "==> Deleting optional CloudFormation scaling stack '$ScaleStackName' (ALB + ASG + HTTP API)..."
  aws --profile $AwsProfile --region $Region cloudformation delete-stack --stack-name $ScaleStackName
}

if ($PruneOldEcrImages -and $ProjectPrefix) {
  foreach ($repo in @("$ProjectPrefix-backend", "$ProjectPrefix-frontend")) {
    Write-Host "==> Pruning untagged ECR images in $repo (keeping tagged rollback releases)..."
    $untagged = aws --profile $AwsProfile --region $Region ecr list-images --repository-name $repo --filter tagStatus=UNTAGGED --query 'imageIds' --output json
    if ($untagged -and $untagged -ne "[]") {
      $tmp = New-TemporaryFile; Set-Content $tmp $untagged -Encoding Ascii
      aws --profile $AwsProfile --region $Region ecr batch-delete-image --repository-name $repo --image-ids "file://$tmp" | Out-Null
      Remove-Item $tmp -Force
    }
  }
}

if ($DeleteUnattachedElasticIps) {
  $eips = aws --profile $AwsProfile --region $Region ec2 describe-addresses --query 'Addresses[?AssociationId==null].AllocationId' --output text
  foreach ($alloc in ($eips -split "\s+" | Where-Object { $_ })) {
    Write-Host "==> Releasing idle unattached Elastic IP ($alloc) to avoid $0.005/hr charge..."
    aws --profile $AwsProfile --region $Region ec2 release-address --allocation-id $alloc
  }
}

Write-Host "==> Cost-protection actions finished. Databases and S3 ticket/receipt buckets were NOT touched."
