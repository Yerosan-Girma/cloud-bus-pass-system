# Core Workflow Diagrams

## 1. Concurrency-Safe Booking & Seat Reservation

```mermaid
sequenceDiagram
  autonumber
  participant P as Passenger Browser
  participant API as Express BookingService
  participant PG as PostgreSQL (ACID TX)
  participant Outbox as Outbox + LocalWorker

  P->>API: POST /api/v1/bookings (tripId, seatIds, idempotencyKey)
  API->>PG: BEGIN TRANSACTION
  API->>PG: SELECT trip FOR UPDATE
  API->>PG: SELECT trip_seats ORDER BY id ASC FOR UPDATE
  API->>PG: Lazy release any seats where reserved_until <= NOW
  alt Seat status != AVAILABLE
    PG-->>API: Rollback & return 409 SEAT_UNAVAILABLE
  else All seats AVAILABLE
    API->>PG: PricingService calculates minor units from fare_versions
    API->>PG: INSERT bookings (PENDING_PAYMENT, expires_at = +10m)
    API->>PG: INSERT booking_seats (is_active_lock = true, partial unique guard)
    API->>PG: Conditional UPDATE trip_seats -> RESERVED + recount available_seats
    API->>PG: INSERT audit_logs + transactional_outbox_events
    PG-->>API: COMMIT -> Return 201 Created (Booking + Fare Snapshot)
  end
  Outbox->>SQS: Relay BOOKING_CREATED & schedule expiration checks
```

## 2. Payment Webhook Verification & Late-Payment Reconciliation

```mermaid
flowchart TD
  WH["POST /api/v1/payments/webhook"] --> SIG{"Valid HMAC-SHA256 Signature?"}
  SIG -- No --> R401["401 Unauthorized + Security Audit"]
  SIG -- Yes --> DUP{"EventId already processed OR Payment already SUCCEEDED?"}
  DUP -- Yes --> R200DUP["200 OK (Idempotent Duplicate Ignored)"]
  DUP -- No --> AMT{"Amount & Currency match PostgreSQL Payment?"}
  AMT -- No --> R400["400 Mismatch + PAYMENT_AMOUNT_TAMPER_DETECTED"]
  AMT -- Yes --> STATUS{"Webhook Status == SUCCEEDED?"}
  STATUS -- No --> MARK["Update Payment FAILED/PENDING + Notify User"]
  STATUS -- Yes --> HOLD{"Booking PENDING_PAYMENT & expires_at > NOW & seats still held?"}
  HOLD -- Yes --> CONFIRM["Booking -> CONFIRMED, TripSeats -> BOOKED, Issue Tickets, Enqueue Outbox"]
  HOLD -- No --> LATE["DO NOT BOOK SEATS! Booking -> REFUND_PENDING, Create Refund REQUESTED, Notify User"]
```

## 3. Single-Use Digital Ticket Validation & Reissue Flow

```mermaid
flowchart LR
  QR["Passenger Ticket QR (Signed {typ, tid, ref})"] --> SCAN["POST /api/v1/tickets/validate (Inspector)"]
  SCAN --> VERIFY{"Valid HMAC & Authorized Trip Inspector?"}
  VERIFY -- No --> FAIL1["Log TicketValidation INVALID + 400/403"]
  VERIFY -- Yes --> TX["PG TX: SELECT ticket FOR UPDATE"]
  TX --> STATE{"Ticket Status"}
  STATE -- REVOKED / Old Reissued Token --> FAILREV["Log REVOKED + 409/404"]
  STATE -- USED --> FAILDUP["Log ALREADY_USED + Duplicate Scan Alert + 409"]
  STATE -- EXPIRED --> FAILEXP["Persist EXPIRED + Log EXPIRED + 409"]
  STATE -- ACTIVE or PENDING_GENERATION --> BOARD["Atomic UPDATE USED + used_at = NOW -> Log VALID -> Outbox -> DynamoDB"]
```
