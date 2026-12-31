# Database & LocalStack CLI Reference (`command.md`)

Quick Windows PowerShell reference for inspecting **PostgreSQL** (`Ticket` database in Docker Compose) and **Amazon DynamoDB** (`bus-pass-events-local` in LocalStack) during development and debugging.

---

## 1. PostgreSQL Commands (Docker Container: `cloud-bus-pass-postgres`)

Docker PostgreSQL stores data persistently inside its Docker volume (`postgres_data`), mapped on Windows host port **`5433`** (`5433 -> 5432`) so it does not collide with host PostgreSQL on port `5432`.

```powershell
# List all tables (\dt)
docker compose exec -T postgres psql -U postgres -d Ticket -c "\dt"

# Open interactive psql shell
docker compose exec postgres psql -U postgres -d Ticket

# Inspect common tables
docker compose exec -T postgres psql -U postgres -d Ticket -c "SELECT id, email, role, status FROM users;"
docker compose exec -T postgres psql -U postgres -d Ticket -c "SELECT id, departure_time, status, available_seats FROM trips ORDER BY departure_time ASC;"
docker compose exec -T postgres psql -U postgres -d Ticket -c "SELECT booking_reference, status, total_amount_minor, currency, expires_at FROM bookings ORDER BY created_at DESC LIMIT 10;"
docker compose exec -T postgres psql -U postgres -d Ticket -c "SELECT ticket_reference, seat_number, status, pdf_s3_key, reissue_count FROM tickets ORDER BY created_at DESC LIMIT 10;"
docker compose exec -T postgres psql -U postgres -d Ticket -c "SELECT pass_reference, status, remaining_rides, expires_at FROM bus_passes ORDER BY created_at DESC LIMIT 10;"
docker compose exec -T postgres psql -U postgres -d Ticket -c "SELECT event_type, status, attempts, published_at FROM transactional_outbox_events ORDER BY created_at DESC LIMIT 15;"

# Run migrations and seeders inside Docker backend
docker compose exec -T backend npm run migrate
docker compose exec -T backend npm run seed
```

> **Optional pgAdmin 4 Connection (Docker DB):**
> If you choose to inspect Docker's PostgreSQL visually in pgAdmin 4: Host = `localhost`, Port = `5433`, Database = `Ticket`, Username = `postgres`.

---

## 2. Amazon DynamoDB Commands (LocalStack: `http://localhost:4566`)

DynamoDB runs inside your reused `localstack` container (`http://localhost:4566`) using AWS CLI profile `localstack` (`us-east-1`, test credentials).

```powershell
# List all DynamoDB tables
aws --profile localstack --endpoint-url http://localhost:4566 dynamodb list-tables

# Describe table schema, status, and item count
aws --profile localstack --endpoint-url http://localhost:4566 dynamodb describe-table `
  --table-name bus-pass-events-local `
  --query "Table.{Name:TableName,Status:TableStatus,ItemCount:ItemCount,Keys:KeySchema}"

# View sample event items as a table
aws --profile localstack --endpoint-url http://localhost:4566 dynamodb scan `
  --table-name bus-pass-events-local `
  --max-items 10 `
  --query "Items[].{pk:pk.S,sk:sk.S,eventType:eventType.S,occurredAt:occurredAt.S}" `
  --output table

# View full JSON of sample items
aws --profile localstack --endpoint-url http://localhost:4566 dynamodb scan `
  --table-name bus-pass-events-local `
  --max-items 5

# Query events by eventType using the Global Secondary Index (eventType-occurredAt-index)
$eav = (@{ ":t" = @{ S = "TICKET_VALIDATED" } } | ConvertTo-Json -Compress) -replace '"', '\"'
aws --profile localstack --endpoint-url http://localhost:4566 dynamodb query `
  --table-name bus-pass-events-local `
  --index-name eventType-occurredAt-index `
  --key-condition-expression "eventType = :t" `
  --expression-attribute-values $eav `
  --no-scan-index-forward `
  --limit 10 `
  --output table `
  --query "Items[].{pk:pk.S,sk:sk.S,eventType:eventType.S,validationResult:validationResult.S}"
```

> **LocalStack Restart Note:** Because the `localstack` container currently runs with persistence disabled, re-run `powershell -ExecutionPolicy Bypass -File .\infrastructure\localstack\init.ps1` after restarting `localstack` to recreate DynamoDB tables, S3 buckets, SQS queues, and SNS topics.

---

## 3. Useful Stack & Health Commands

```powershell
# Start / check LocalStack & provision resources
docker start localstack
powershell -ExecutionPolicy Bypass -File .\infrastructure\localstack\init.ps1

# Check Docker containers and system health
docker compose ps
node scripts/health-check.js

# Watch backend & background worker logs
docker compose logs -f backend worker
```
