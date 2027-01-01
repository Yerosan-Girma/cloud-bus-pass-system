param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectPrefix,

  [string]$Region = "eu-central-1",
  [string]$AwsProfile = "buspass-staging",
  [string]$ImageTag = "",
  [ValidateSet("linux/amd64", "linux/arm64")]
  [string]$Platform = "linux/arm64",
  [string]$ViteApiBaseUrl = "/api/v1",
  [switch]$ConfirmRealAws
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmRealAws) {
  throw "Safety guard: pass -ConfirmRealAws explicitly to push production images to Amazon ECR."
}
if ($AwsProfile -eq "localstack" -or $env:AWS_ENDPOINT_URL) {
  throw "Safety guard: unset AWS_ENDPOINT_URL and never use the 'localstack' profile for ECR deployment."
}

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $repoRoot

if (-not $ImageTag) {
  $ImageTag = (git rev-parse --short HEAD).Trim()
}

$accountId = aws --profile $AwsProfile --region $Region sts get-caller-identity --query 'Account' --output text
if ($LASTEXITCODE -ne 0 -or -not $accountId) { throw "Failed STS caller identity lookup." }

$registry = "$accountId.dkr.ecr.$Region.amazonaws.com"
$backendRepo = "$registry/$ProjectPrefix-backend"
$frontendRepo = "$registry/$ProjectPrefix-frontend"

Write-Host "==> Logging into Amazon ECR ($registry)..."
$pwd = aws --profile $AwsProfile --region $Region ecr get-login-password
if ($LASTEXITCODE -ne 0) { throw "ECR login failed." }
$pwd | docker login --username AWS --password-stdin $registry | Out-Null

Write-Host "==> Building backend:prod for $Platform (tag: $ImageTag)..."
docker buildx build --platform $Platform -f backend/Dockerfile --target prod --load -t "${backendRepo}:${ImageTag}" -t "${backendRepo}:latest" .
if ($LASTEXITCODE -ne 0) { throw "Backend Docker build failed." }

Write-Host "==> Building frontend:prod for $Platform (tag: $ImageTag)..."
docker buildx build --platform $Platform -f frontend/Dockerfile --target prod --build-arg "VITE_API_BASE_URL=$ViteApiBaseUrl" --load -t "${frontendRepo}:${ImageTag}" -t "${frontendRepo}:latest" .
if ($LASTEXITCODE -ne 0) { throw "Frontend Docker build failed." }

Write-Host "==> Pushing images to ECR (retaining previous SHA tags per ECR lifecycle policy)..."
docker push "${backendRepo}:${ImageTag}"
docker push "${backendRepo}:latest"
docker push "${frontendRepo}:${ImageTag}"
docker push "${frontendRepo}:latest"

Write-Host "==> ECR push complete:"
Write-Host "    ECR_BACKEND_IMAGE=${backendRepo}:${ImageTag}"
Write-Host "    ECR_FRONTEND_IMAGE=${frontendRepo}:${ImageTag}"
