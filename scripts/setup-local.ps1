$ErrorActionPreference = "Stop"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $repoRoot

Write-Host "==> 1. Preparing local environment files..."
if (-not (Test-Path ".env")) {
  Copy-Item ".env.example" ".env"
  Write-Host "Created root .env from .env.example (fill dev JWT secrets if running on host)."
}
if (-not (Test-Path "backend\.env")) {
  Copy-Item "backend\.env.example" "backend\.env"
}
if (-not (Test-Path "frontend\.env")) {
  Copy-Item "frontend\.env.example" "frontend\.env"
}

Write-Host "==> 2. Verifying Docker Desktop..."
docker info | Out-Null

Write-Host "==> 3. Verifying existing LocalStack container at http://localhost:4566..."
$health = Invoke-RestMethod -Uri "http://localhost:4566/_localstack/health" -TimeoutSec 5
Write-Host "LocalStack status OK (version: $($health.version), edition: $($health.edition))"

Write-Host "==> 4. Installing npm workspace dependencies..."
npm install

Write-Host "==> 5. Provisioning LocalStack AWS resources..."
node scripts/provision-local-aws.js

Write-Host "==> 6. Starting Docker Compose services (Postgres, Backend, Worker, Frontend)..."
docker compose up -d --build

Write-Host "==> 7. Waiting for PostgreSQL and running Sequelize migrations and seeders..."
Start-Sleep -Seconds 5
docker compose exec -T backend npm run migrate
docker compose exec -T backend npm run seed

Write-Host "==> 8. Running health check..."
node scripts/health-check.js
