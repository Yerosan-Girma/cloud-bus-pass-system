param(
  [string]$EndpointUrl = $(if ($env:AWS_ENDPOINT_URL) { $env:AWS_ENDPOINT_URL } else { "http://localhost:4566" }),
  [string]$Region = $(if ($env:AWS_REGION) { $env:AWS_REGION } else { "us-east-1" }),
  [string]$Profile = "localstack"
)

$ErrorActionPreference = "Stop"

Write-Host "[localstack-init] Checking LocalStack health at $EndpointUrl..."
try {
  $health = Invoke-RestMethod -Uri "$EndpointUrl/_localstack/health" -TimeoutSec 5
  Write-Host "[localstack-init] LocalStack edition: $($health.edition) | version: $($health.version)"
} catch {
  throw "LocalStack is not reachable at $EndpointUrl. Start the existing LocalStack container before running init.ps1."
}

$env:AWS_ACCESS_KEY_ID = "test"
$env:AWS_SECRET_ACCESS_KEY = "test"
$env:AWS_DEFAULT_REGION = $Region

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$provisionScript = Join-Path $repoRoot "scripts\provision-local-aws.js"

if (Test-Path $provisionScript) {
  Write-Host "[localstack-init] Running idempotent Node AWS SDK v3 provisioner..."
  $env:AWS_ENDPOINT_URL = $EndpointUrl
  $env:AWS_REGION = $Region
  node $provisionScript
  if ($LASTEXITCODE -ne 0) {
    throw "provision-local-aws.js exited with code $LASTEXITCODE"
  }
} else {
  throw "Missing provision script at $provisionScript"
}
