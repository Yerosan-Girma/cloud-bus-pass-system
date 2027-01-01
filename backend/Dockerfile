FROM node:22-slim AS base

WORKDIR /app

# Copy workspace manifests first for efficient dependency layer caching
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
COPY shared/package.json ./shared/
COPY lambdas/ticket-generator/package.json ./lambdas/ticket-generator/
COPY lambdas/receipt-generator/package.json ./lambdas/receipt-generator/
COPY lambdas/notification-worker/package.json ./lambdas/notification-worker/
COPY lambdas/booking-expiration/package.json ./lambdas/booking-expiration/
COPY lambdas/event-processor/package.json ./lambdas/event-processor/

RUN npm ci --workspace=backend --workspace=shared --workspace=lambdas/ticket-generator --workspace=lambdas/receipt-generator --workspace=lambdas/notification-worker --workspace=lambdas/booking-expiration --workspace=lambdas/event-processor --no-audit --no-fund

COPY shared ./shared
COPY lambdas ./lambdas
COPY backend ./backend

WORKDIR /app/backend

EXPOSE 5000

HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://localhost:5000/api/v1/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

FROM base AS prod
ENV NODE_ENV=production
CMD ["npm", "start"]

FROM base AS dev
ENV NODE_ENV=development
CMD ["npm", "run", "dev"]
