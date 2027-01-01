param(
  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging"
)

$ErrorActionPreference = "Continue"

if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: this read-only inspector is for real AWS accounts; unset AWS_ENDPOINT_URL and do not pass 'localstack'."
}

Write-Host "====================================================="
Write-Host " BusGo Cloud - AWS Resource, Free Tier & Cost Check  "
Write-Host " (Read-Only: creates/modifies/deletes ZERO resources)"
Write-Host "====================================================="

$identity = aws --profile $AwsProfile --region $Region sts get-caller-identity --output json 2>$null | ConvertFrom-Json
if (-not $identity) { throw "Unable to authenticate profile '$AwsProfile'. Configure AWS CLI credentials first." }
Write-Host "Account ID : $($identity.Account)"
Write-Host "Caller ARN : $($identity.Arn)"
Write-Host "Region     : $Region"
Write-Host ""

Write-Host "==> 1. EC2 Instances (Running / Stopped):"
aws --profile $AwsProfile --region $Region ec2 describe-instances --query 'Reservations[].Instances[].{Id:InstanceId,Type:InstanceType,State:State.Name,PublicIp:PublicIpAddress,Name:Tags[?Key==`Name`].Value|[0]}' --output table

Write-Host "==> 2. EBS Volumes & Snapshots (Incur storage cost even when EC2 stopped!):"
aws --profile $AwsProfile --region $Region ec2 describe-volumes --query 'Volumes[].{Id:VolumeId,SizeGB:Size,Type:VolumeType,State:State}' --output table

Write-Host "==> 3. Public IPv4 / Elastic IPs ($0.005/hr outside 750h EC2 Free Tier):"
aws --profile $AwsProfile --region $Region ec2 describe-addresses --query 'Addresses[].{PublicIp:PublicIp,AssociationId:AssociationId,AllocationId:AllocationId}' --output table

Write-Host "==> 4. Optional Paid Networking & Load Balancers (Should stay EMPTY on Low-Cost Config A):"
aws --profile $AwsProfile --region $Region ec2 describe-nat-gateways --query 'NatGateways[].{Id:NatGatewayId,State:State}' --output table
aws --profile $AwsProfile --region $Region elbv2 describe-load-balancers --query 'LoadBalancers[].{Name:LoadBalancerName,State:State.Code,Type:Type}' --output table

Write-Host "==> 5. Amazon RDS Instances (Should be EMPTY if using Neon Free Plan):"
aws --profile $AwsProfile --region $Region rds describe-db-instances --query 'DBInstances[].{Id:DBInstanceIdentifier,Class:DBInstanceClass,MultiAZ:MultiAZ,StorageGB:AllocatedStorage,Status:DBInstanceStatus}' --output table

Write-Host "==> 6. ECR Repositories & Image Count:"
$repos = aws --profile $AwsProfile --region $Region ecr describe-repositories --query 'repositories[].repositoryName' --output text 2>$null
foreach ($r in ($repos -split "\s+" | Where-Object { $_ })) {
  $imgCount = aws --profile $AwsProfile --region $Region ecr list-images --repository-name $r --query 'imageIds | length(@)' --output text
  Write-Host "    $r : $imgCount image(s)"
}

Write-Host "==> 7. CloudWatch Log Groups & Stored Bytes:"
aws --profile $AwsProfile --region $Region logs describe-log-groups --log-group-name-prefix "/aws/" --query 'logGroups[?contains(logGroupName,`bus`) || contains(logGroupName,`cloud-bus`)].{Name:logGroupName,RetentionDays:retentionInDays,StoredBytes:storedBytes}' --output table

Write-Host "==> 8. AWS Budgets Configured:"
aws --profile $AwsProfile budgets describe-budgets --account-id $identity.Account --query 'Budgets[].{Name:BudgetName,LimitUSD:BudgetLimit.Amount,ActualUSD:CalculatedSpend.ActualSpend.Amount,ForecastUSD:CalculatedSpend.ForecastedSpend.Amount}' --output table 2>$null

Write-Host "==> 9. Free Tier Usage Summary (aws freetier):"
aws --profile $AwsProfile --region us-east-1 freetier get-free-tier-usage --max-results 20 --query 'freeTierUsages[].{Service:service,Usage:actualUsageAmount,Limit:limit,Unit:unit,Forecast:forecastedUsageAmount}' --output table 2>$null

$startDate = (Get-Date -Day 1).ToString("yyyy-MM-dd")
$endDate = (Get-Date).AddDays(1).ToString("yyyy-MM-dd")
Write-Host "==> 10. Month-To-Date AWS Cost Explorer ($startDate to $endDate, Unblended & NetAmortized after credits):"
aws --profile $AwsProfile --region us-east-1 ce get-cost-and-usage --time-period "Start=$startDate,End=$endDate" --granularity MONTHLY --metrics "UnblendedCost" "NetUnblendedCost" --group-by Type=DIMENSION,Key=SERVICE --query 'ResultsByTime[0].Groups[].{Service:Keys[0],GrossUSD:Metrics.UnblendedCost.Amount,NetAfterCreditsUSD:Metrics.NetUnblendedCost.Amount}' --output table 2>$null
