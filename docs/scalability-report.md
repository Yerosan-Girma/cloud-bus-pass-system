# Scalability, Connection Management & Reliability Architecture

## 1. Stateless Backend & Horizontal Elasticity

- **Zero In-Memory Session/Booking State**: Authentication tokens are verified statelessly via JWT signatures (`refresh_tokens` stored in PostgreSQL), idempotency keys live in `idempotency_records`, and seat reservations live strictly in PostgreSQL rows. Any number of Express instances or Lambda containers can run concurrently behind API Gateway or an Application Load Balancer.
- **Separate Server / Lambda Entrypoints**:
  - `backend/src/server.js`: Containerized Node.js Express runtime (`SIGTERM` pool shutdown).
  - `backend/src/lambda.js`: Serverless handler exporting `serverless(app)` for AWS Lambda HTTP API proxy integration.

## 2. Database Connection Strategy Under High Concurrency

- **Serverless Connection Protection**: Unbounded AWS Lambda concurrency can exhaust PostgreSQL `max_connections`.
  - In **Lambda** deployments: keep `Sequelize` pool limits small per container (`max: 2`, `idle: 5000`, `acquire: 10000`) combined with **reserved Lambda concurrency limits** and external pooled endpoints (Neon pooled PgBouncer endpoint `*-pooler.*` when using Option A).
  - In **Docker / EC2** deployments: persistent Sequelize pool (`min: 2, max: 15`) reuses TCP connections without per-request handshake overhead.
- **Indexing & Pagination**: Composite indexes cover hot lookups (`trips(route_id, departure_time)`, `trips(bus_id, departure_time)`, `bookings(user_id, status)`, `tickets(token_id)`), and all collection endpoints enforce bounded `page`/`limit` pagination.

## 3. Asynchronous Buffering & Backpressure

- **Transactional Outbox + SQS + DLQ**: PDF ticket generation (PDFKit + QRCode PNG + S3 PutObject), receipt PDF generation, SNS fan-out, and DynamoDB analytics run asynchronously outside the critical booking HTTP request path.
- **Retry & Recovery**: Outbox relay uses exponential backoff up to 5 retries; failed SQS messages divert cleanly to Dead-Letter Queues (`maxReceiveCount: 3`); administrators can inspect metrics and trigger `POST /api/v1/admin/outbox/retry`.
- **Graceful Degradation**: A temporary failure in S3, SNS, or background workers NEVER invalidates a confirmed booking—tickets render valid QR codes immediately and generate PDFs on demand if S3 key population was delayed.

## 4. Academic Architecture Option: EC2 Auto Scaling / ECS

For academic scaling demonstrations requiring virtual-machine horizontal elasticity:
- Containerized `cloud-bus-pass-backend` and `cloud-bus-pass-frontend` images from **Amazon ECR** can run inside an **ECS Service** or **EC2 Auto Scaling Group (ASG)** behind an Application Load Balancer targeting CPU/request-count thresholds, sharing **Neon/RDS PostgreSQL**, **S3**, **DynamoDB**, and **SQS/SNS**. This topology is **not** provisioned by default to keep AWS Free Tier costs near zero.
