# Booking and cloud upgrade

## Run an existing installation in Windows PowerShell

Start Docker Desktop and your existing LocalStack instance. Back up the PostgreSQL database first. Run the following from the repository root with a clean working tree.

```powershell
git fetch origin
git switch improvements/booking-cloud
git pull --ff-only
npm ci
Invoke-RestMethod "http://localhost:4566/_localstack/health"
powershell -ExecutionPolicy Bypass -File .\infrastructure\localstack\init.ps1
docker compose build
docker compose up -d postgres
docker compose run --rm backend npm run migrate
docker compose up -d
docker compose ps
Start-Process "http://localhost:5173"
```

Keep the existing database volume. Seed only a new development database with `docker compose exec -T backend npm run seed`. Migrations 202701010001 through 003 add traveler and support data, live-update triggers and the pass usage index, and verification fields. Rolling back drops new data. Restore the backup if you need to revert.

## Walk through the changes

| Page | What to check | Code to read |
| --- | --- | --- |
| Home and Book a Trip | Choose English, Afaan Oromo or Amharic. The navigation and search language persists. Filter available trips before paging through results. | [Search](../frontend/src/pages/public/SearchTripsPage.jsx) and [trip queries](../backend/src/repositories/trip.repository.js) |
| Select Seats and Checkout | Open the same trip in two browser sessions. Hold a seat and check the second session. Enter each traveler's details. The server calculates the fare. | [Live updates](../backend/src/events/liveUpdates.js) and [reservations](../backend/src/services/booking/booking.service.js) |
| My Bookings and Tickets | Change all unused seats on a future confirmed booking. Choose the same route, operator and fare per seat. Verify the original QR stops working. A price difference leaves the booking untouched. | [Exchange transaction](../backend/src/services/booking/changeBooking.js) |
| Passes and Inspector | Select the trip and scan a pass. Another scan for that departure must not consume a second ride. Inspect the passenger ride history. | [Pass validation](../backend/src/services/pass/pass.service.js) |
| Operator | Compare bookings with the boarding manifest. Try overlapping schedules or maintenance during an active trip. Move a confirmed trip to boarding without changing its times. Cancellation creates passenger notifications and queues eligible refunds for settlement. | [Operator logic](../backend/src/services/operator/operator.service.js) |
| Contact and Support | Send an inquiry while signed in. Reply from Admin and check the passenger inbox. Guest inquiries require manual email follow-up. | [Support API](../backend/src/routes/v1/support.routes.js) |
| Admin | Publish or clear the public notice. Review refunds, verify pending Chapa submissions and monitor outbox retries. | [Admin pages](../frontend/src/pages/admin/AdminPages.jsx) |
| Profile and Security | Request a 15-minute email verification code. Password reset links expire after 30 minutes. Both require configured email delivery. | [Authentication](../backend/src/services/auth/auth.service.js) |

## Production checklist

- Use a direct PostgreSQL connection for LISTEN. Transaction pooling cannot guarantee a persistent listener. Allow one dedicated connection plus the Sequelize pool per Express process. Use verified TLS and supply the appropriate CA through the runtime trust store. Keep TLS options out of the connection string when they override driver settings.
- Configure DATABASE_URL, HTTPS FRONTEND_URL, separate random JWT_ACCESS_SECRET, JWT_REFRESH_SECRET and QR_SIGNING_SECRET values of at least 32 characters, and the AWS resource variables in [production Compose](../docker-compose.prod.yml). Keep signing secrets consistent between API, worker and Lambda. Rotating a signing key can invalidate outstanding tickets or sessions.
- Keep local payments on mock. Test Chapa in a sandbox with PAYMENT_PROVIDER=chapa, CHAPA_SECRET_KEY, CHAPA_WEBHOOK_SECRET and the provider webhook pointed to /api/v1/payments/webhook. Verify payment amounts and refunds against the provider dashboard. If a refund submission was interrupted before its provider reference was stored, reconcile it manually before any retry.
- Email defaults to disabled. Set EMAIL_PROVIDER=ses and SES_FROM_EMAIL to a verified sender and grant ses:SendEmail in the configured region. Use approved test recipients. Provider acceptance does not prove inbox delivery. SMS is disabled. Queues are at least once, so external notifications can repeat after a crash.
- Keep private S3 objects, DynamoDB, SQS queues and dead-letter queues, SNS subscriptions and IAM permissions configured. The worker relays the outbox, expires holds, and consumes both queues by default. To use Lambda for booking documents, build [the Lambda image](../lambdas/Dockerfile) from the repository root, configure database and AWS access and the booking queue mapping, then set BOOKING_CONSUMER=lambda on the worker. Keep the worker running. LocalStack probe packages are for smoke checks only.
- [The optional scaling template](../infrastructure/aws/scale.yml) needs an existing VPC, private subnets across availability zones, instance security group, versioned launch template serving Express on port 5000, booking queue and dead-letter queue names, and an operations SNS topic ARN. It adds a private load balancer, API Gateway HTTP API with VPC link, a 2–6 instance Auto Scaling group and CloudWatch alarms. Ensure network access to PostgreSQL, AWS and payment endpoints. Check account costs before creating resources.
- Use a disposable test database and local AWS emulator for tests. Run `npm run test:backend`, `npm run lint:frontend`, `npm run test:frontend`, `npm run build:frontend` and, against the running seeded app, `npx playwright test`. A 100-request single-seat race checks consistency. Run the k6 scenarios separately for capacity planning.

## Scope

Reservations cover one departure. Round-trip checkout, paid fare differences, offline boarding, nearby-station routing, driver rosters, passenger reviews, SMS delivery and full dashboard translation remain outside this change. No infrastructure or live payment has been provisioned by this upgrade.
