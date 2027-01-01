FROM node:22-slim AS base

WORKDIR /app

# Copy workspace manifests first for dependency caching
COPY package.json package-lock.json ./
COPY frontend/package.json ./frontend/
COPY backend/package.json ./backend/
COPY shared/package.json ./shared/
COPY lambdas/ticket-generator/package.json ./lambdas/ticket-generator/
COPY lambdas/receipt-generator/package.json ./lambdas/receipt-generator/
COPY lambdas/notification-worker/package.json ./lambdas/notification-worker/
COPY lambdas/booking-expiration/package.json ./lambdas/booking-expiration/
COPY lambdas/event-processor/package.json ./lambdas/event-processor/

RUN npm ci --workspace=frontend --workspace=shared --no-audit --no-fund

COPY shared ./shared
COPY frontend ./frontend

WORKDIR /app/frontend

FROM base AS build
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
RUN npm run build

FROM nginx:1.27-alpine AS prod
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80 443
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
CMD ["nginx", "-g", "daemon off;"]

FROM base AS dev
EXPOSE 5173
CMD ["npm", "run", "dev"]
