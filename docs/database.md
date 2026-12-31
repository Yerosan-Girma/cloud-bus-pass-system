# Database Design, Entity-Relationship Diagram & Access Patterns

## 1. Engine & Financial Integrity Rules

- **Authoritative Relational Database**: PostgreSQL (`Ticket` database; port `5432` host PostgreSQL 19, port `5433` mapped Docker `postgres:16-alpine`).
- **ORM & Migrations**: Sequelize ORM with CommonJS migrations (`backend/migrations/*.cjs`) and seeders (`backend/seeders/*.cjs`).
- **Monetary Values**: Stored exclusively as integer minor units (`BIGINT *_minor`, e.g., `26500` = `ETB 265.00`) alongside ISO-4217 currency code. Zero floating-point arithmetic is used in pricing, payments, or refunds.
- **Timestamps**: Stored in UTC (`TIMESTAMPTZ`).

## 2. PostgreSQL Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
  USERS ||--o{ REFRESH_TOKENS : owns
  USERS ||--o{ BUS_OPERATORS : manages
  USERS ||--o{ OPERATOR_STAFF : works_as
  BUS_OPERATORS ||--o{ OPERATOR_STAFF : employs
  BUS_OPERATORS ||--o{ BUSES : owns
  BUS_OPERATORS ||--o{ ROUTES : operates
  BUS_OPERATORS ||--o{ TRIPS : schedules
  BUSES ||--o{ BUS_SEATS : defines
  BUSES ||--o{ TRIPS : assigned_to
  STATIONS ||--o{ ROUTES : origin_destination
  ROUTES ||--o{ TRIPS : hosts
  ROUTES ||--o{ FARE_RULES : priced_by
  FARE_RULES ||--o{ FARE_VERSIONS : versions
  TRIPS ||--o{ TRIP_SEATS : initializes
  USERS ||--o{ BOOKINGS : creates
  TRIPS ||--o{ BOOKINGS : booked_for
  FARE_VERSIONS ||--o{ BOOKINGS : snapshot_source
  BOOKINGS ||--o{ BOOKING_SEATS : holds
  TRIP_SEATS ||--o{ BOOKING_SEATS : locked_by
  BOOKINGS ||--o{ PAYMENTS : paid_via
  BOOKINGS ||--o{ TICKETS : issues
  BOOKINGS ||--o{ REFUNDS : refunds
  PAYMENTS ||--o{ REFUNDS : settled_against
  TICKETS ||--o{ TICKET_VALIDATIONS : scanned_in
  BUS_OPERATORS ||--o{ BUS_PASS_PLANS : offers
  BUS_PASS_PLANS ||--o{ BUS_PASSES : instantiates
  USERS ||--o{ BUS_PASSES : holds
  BUS_PASSES ||--o{ PASS_USAGE : deducted_in
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ AUDIT_LOGS : triggers
```

## 3. Critical Concurrency & Security Constraints

- **`booking_seats_active_trip_seat_uq`**: Partial unique index on `booking_seats (trip_seat_id) WHERE is_active_lock = true` guaranteeing that even at SQL storage level, no two active bookings can hold the same seat concurrently.
- **`trip_seats` Row Locking**: Booking creation acquires `SELECT ... FOR UPDATE` ordered deterministically by `id ASC` to prevent deadlocks, lazily releases expired holds inside the same ACID transaction, updates conditionally (`WHERE status = 'AVAILABLE'`), and recalculates `trips.available_seats`.
- **`fare_versions` Immutability**: Updating route pricing closes the current `FareVersion.effectiveTo` and writes a new version row, preserving `bookings.fare_snapshot` (JSONB) on all past reservations.
- **`pass_usage` Idempotency**: Unique `idempotency_key` prevents duplicate ride deductions during inspector retries.
- **`transactional_outbox_events`**: Committed atomically inside booking, confirmation, cancellation, and validation transactions so background SQS/SNS events are never lost or published ahead of commit.

## 4. Amazon DynamoDB Non-Relational Access Patterns

| Pattern | Partition Key (`pk`) | Sort Key (`sk`) | GSI (`eventType-occurredAt-index`) | TTL |
| --- | --- | --- | --- | --- |
| Outbox Dedup / Domain Activity | `DEDUP#<outboxId>` / `EVENT#<aggregateId>` | `<eventType>` / `<occurredAt>#<id>` | `eventType` + `occurredAt` | +90 days |
| High-Volume Ticket Scan Events | `SCAN#<ticketId>` | `<occurredAt>#<scanId>` | `eventType = 'TICKET_VALIDATED'` | +180 days |
| Notification Delivery Audit | `NOTIF#<userId>` | `<occurredAt>#<notificationId>` | `eventType = 'NOTIFICATION_DISPATCHED'` | +30 days |

> DynamoDB is **never** used as a conflicting source of truth for seat availability, fares, payment amounts, or ticket/pass validity—PostgreSQL remains strictly authoritative.
