# Performance & Load Testing Report

**System:** BusGo Cloud (`cloud-bus-pass-system`)  
**Environment:** Isolated local Docker Compose stack (`cloud-bus-pass-backend` Node 22, `cloud-bus-pass-postgres` PostgreSQL 16-alpine, `cloud-bus-pass-frontend` Vite dev server, `cloud-bus-pass-worker`), `localstack` Pro `2026.12.0`, and Grafana `k6 v0.55.0` (`grafana/k6:0.55.0`).  
**Date:** 2027-01-01  

> **Scope Disclaimer:** All measurements below come from a single-host local Windows/Docker environment with virtualized bridge networking. Local throughput and latency figures characterize single-node behavior and concurrency bottlenecks—they do **not** certify multi-AZ AWS production capacity.

---

## 1. Test Scenarios Executed

| Profile / Script | Endpoint Coverage | VU Ramp Schedule | Target Origin |
| --- | --- | --- | --- |
| **Staged Read Load** ([`tests/load/bus-pass-load-test.js`](../tests/load/bus-pass-load-test.js), `LOAD_PROFILE=staged`) | `GET /api/v1/health`, `GET /api/v1/trips?origin=Addis`, `GET /api/v1/trips/:id/seats` | `15s@10 -> 20s@50 -> 20s@100 -> 15s@0` (`70s`) | `http://host.docker.internal:5000` (Compose Backend) |
| **Progressive Stress Load** ([`tests/load/bus-pass-load-test.js`](../tests/load/bus-pass-load-test.js), `LOAD_PROFILE=stress`) | `GET /api/v1/health`, `GET /api/v1/trips?origin=Addis`, `GET /api/v1/trips/:id/seats` | `15s@10 -> 20s@50 -> 20s@100 -> 20s@250 -> 20s@500 -> 15s@0` (`110s`) | `http://host.docker.internal:5000` (Compose Backend) |
| **Authenticated Mixed Workflow & Write Contention** ([`tests/load/authenticated-flows-load.js`](../tests/load/authenticated-flows-load.js)) | Frontend `/`, `POST /auth/login` (sampled 1:10), `GET /bookings/me?limit=10`, `POST /bookings`, `POST /payments/initiate`, `POST /payments/:id/simulate`, `GET /bookings/:id`, `POST /tickets/validate` | `10s@10 -> 15s@50 -> 15s@100 -> 10s@0` (`50s`, `60`-seat isolated test trip) | `http://host.docker.internal:5001` (`LOGIN_RATE_LIMIT_MAX=50000`) & `:5173` |
| **100-Request Single-Seat Contention** (`backend/tests/concurrency/doubleBookingAndRaces.test.js`) | `POST /api/v1/bookings` against 1 identical `TripSeat` (`Promise.all` burst of 100 calls) | `100` concurrent requests in parallel | Express + PostgreSQL (`SERIALIZABLE`/row locks) |

---

## 2. Measured Results

### 2.1 Staged Read Load (`10 -> 50 -> 100` VUs, `70s`)

| Metric | Observed Value | Target | Status |
| --- | --- | --- | --- |
| Total HTTP Requests / Iterations | `11,406` reqs (`162.06 req/s`) / `3,802` iterations | — | **PASS** |
| Checks Passed | `100.00%` (`11,406 / 11,406`) | `>= 99%` | **PASS** |
| Unexpected Failure Rate (`http_req_failed`) | `0.00%` (`0 / 11,406`) | `< 1%` | **PASS** |
| Overall `http_req_duration` (`avg` / `med` / `p95` / `p99` / `max`) | `91.66ms` / `79.91ms` / **`236.35ms`** / `303.42ms` / `469.37ms` | `p(95) < 500ms` | **PASS** |
| `search_trips_duration` (`avg` / `p95` / `p99` / `max`) | `69.95ms` / **`152.51ms`** / `204.54ms` / `299.40ms` | `p(95) < 500ms` | **PASS** |
| `seat_map_duration` (`avg` / `p95` / `p99` / `max`) | `85.58ms` / **`195.59ms`** / `264.83ms` / `342.88ms` | `p(95) < 500ms` | **PASS** |
| `health_duration` (`avg` / `p95` / `p99` / `max`) | `119.47ms` / **`280.93ms`** / `370.95ms` / `469.38ms` | `p(95) < 500ms` | **PASS** |

---

### 2.2 Progressive Stress Load (`10 -> 50 -> 100 -> 250 -> 500` VUs, `110s`)

| Metric | Observed Value | Single-Node Observation |
| --- | --- | --- |
| Total HTTP Requests / Iterations | `16,455` reqs (`149.23 req/s`) / `5,485` iterations | Sustained load with zero dropped requests |
| Checks Passed | `100.00%` (`16,455 / 16,455`) | `100%` HTTP 200 contract intact |
| Unexpected Failure Rate (`http_req_failed`) | `0.00%` (`0 / 16,455`) | Zero server timeouts, zero `5xx` errors |
| Overall `http_req_duration` (`avg` / `med` / `p95` / `p99` / `max`) | `967.10ms` / `505.89ms` / **`3.99s`** / `7.11s` / `8.03s` | Crossed `p(95) < 1500ms` stress threshold at 250–500 VUs |
| `search_trips_duration` (`avg` / `p95` / `p99` / `max`) | `627.62ms` / `2,336.68ms` / `3,728.46ms` / `4,186.99ms` | Queued on single Node.js event loop at >=250 VUs |
| `seat_map_duration` (`avg` / `p95` / `p99` / `max`) | `841.23ms` / `3,210.26ms` / `4,911.29ms` / `5,759.53ms` | Queued on single Node.js event loop at >=250 VUs |
| `health_duration` (`avg` / `p95` / `p99` / `max`) | `1,432.48ms` / `6,074.82ms` / `7,804.55ms` / `8,037.67ms` | Reflects event-loop saturation under 500 VUs |

---

### 2.3 Authenticated Mixed Workflow & Seat Contention (`10 -> 50 -> 100` VUs, `50s`)

Expected `409 SEAT_UNAVAILABLE` conflicts are separated via `http.expectedStatuses({ min: 200, max: 299 }, 409)` and counted under `expected_conflict_count` rather than `unexpected_error_rate`.

| Metric | Observed Value | Target / Analysis |
| --- | --- | --- |
| Total HTTP Requests / Iterations | `4,576` reqs (`73.05 req/s`) / `1,989` iterations | — |
| Checks Passed | `100.00%` (`2,244 / 2,244`) | **PASS** |
| `unexpected_error_rate` (`http_req_failed`) | `0.05%` (`1 / 1,989` iters; `1` Vite dev socket dial timeout on teardown) | `< 1.00%` (**PASS**) |
| Contested Bookings Won vs. Expected Conflicts | **`60` confirmed / `40` `409 SEAT_UNAVAILABLE`** across 100 VUs on a `60`-seat trip | **PASS** (Zero double-bookings) |
| `home_page_duration` (`avg` / `p95` / `p99`) | `9.01ms` / **`23.68ms`** / `42.20ms` | **PASS** |
| `login_duration` (`avg` / `p95` / `p99`) | `1,066.20ms` / **`2,555.13ms`** / `2,848.96ms` | `bcrypt` saturates Node `libuv` 4-thread pool |
| `dashboard_read_duration` (`avg` / `p95` / `p99`) | `471.30ms` / **`1,234.50ms`** / `1,656.72ms` | Read latency pushed above `500ms` during concurrent `bcrypt` burst |
| `booking_create_duration` (`avg` / `p95` / `p99`) | `1,688.32ms` / **`3,213.71ms`** / `3,505.98ms` | Exceeded `1s` P95 due to same-trip `FOR UPDATE` queue + `bcrypt` CPU contention |
| `payment_simulate_duration` (`avg` / `p95` / `p99`) | `986.59ms` / **`2,360.83ms`** / `2,936.32ms` | Confirms webhook HMAC settlement + ticket generation inline |
| `qr_validate_duration` (`avg` / `p95` / `p99`) | `1,419.65ms` / **`3,749.70ms`** / `4,100.24ms` | Exceeded `1s` under simultaneous `bcrypt`/booking write saturation |

---

## 3. Infrastructure Resource & Connection Observations

Measured via `docker stats --no-stream` and PostgreSQL `pg_stat_activity`:

| Container / Component | Idle Baseline | Peak Window (`~500` VUs @ `82s`) |
| --- | --- | --- |
| `cloud-bus-pass-backend` | `0.02% CPU` / `113.0 MiB` | **`102.95% CPU`** / `304.9 MiB` (`137 MB` in / `185 MB` out) |
| `cloud-bus-pass-postgres` | `0.00% CPU` / `48.16 MiB` | `29.19% CPU` / `48.78 MiB` (`61.2 MB` in / `131 MB` out) |
| `cloud-bus-pass-worker` | `0.02% CPU` / `82.45 MiB` | `0.01% CPU` / `85.94 MiB` |
| `cloud-bus-pass-frontend` | `0.45% CPU` / `163.4 MiB` | `0.19% CPU` / `161.3 MiB` |
| `localstack` | `0.06% CPU` / `666.7 MiB` | `0.08% CPU` / `597.5 MiB` |
| PostgreSQL `Ticket` Connections | `1 active`, `3 idle` (`4` total) | `1 active`, `12 idle` (`13` total, capped cleanly inside pool limit `max: 15`) |

---

## 4. Identified Bottlenecks & Tuning Recommendations

1. **Single-Core Node.js Saturation Beyond 100 VUs (Horizontal Scaling Required):** PostgreSQL stayed healthy at `29.19% CPU` and `13` pooled connections during the 500-VU peak, while `cloud-bus-pass-backend` hit `102.95% CPU`. Deploying >=2 stateless replicas behind the AWS ALB + EC2 Auto Scaling Group (`infrastructure/aws/scale.yml`, `MinSize: 1 / MaxSize: 3`) directly removes this single-event-loop ceiling.
2. **`bcrypt` `libuv` Thread-Pool Contention on Login Bursts:** Concurrent logins consume Node's default 4 `libuv` threads (`UV_THREADPOOL_SIZE=4`), slowing concurrent I/O and database callbacks (`login` P95 `2.56s`). Setting `UV_THREADPOOL_SIZE=16` on multi-vCPU EC2 hosts and offloading auth bursts horizontally reduces cross-request queuing.
3. **Production Keep-Alive Alignment:** Updated [`backend/src/server.js`](../backend/src/server.js) (`keepAliveTimeout = 65000`, `headersTimeout = 66000`) to exceed AWS ALB's 60-second idle timeout and prevent premature TCP socket resets under high connection churn.
4. **Slow Query & Index Verification:** Confirmed `82` PostgreSQL indexes and `114` constraints (including `booking_seats_active_trip_seat_uq`, `trip_seats_status_expiry_idx`, composite `(route_id, departure_time)` / `(user_id, status)` indexes) with zero negative seat counts (`available_seats >= 0`) and zero connection leaks.
