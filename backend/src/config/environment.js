import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BACKEND_ROOT = path.resolve(__dirname, '../..');
const MONOREPO_ROOT = path.resolve(BACKEND_ROOT, '..');

// Load backend/.env first if present, then root .env without overwriting existing env vars
dotenv.config({ path: path.join(BACKEND_ROOT, '.env') });
dotenv.config({ path: path.join(MONOREPO_ROOT, '.env') });

const nodeEnv = process.env.NODE_ENV || 'development';

function isLocalUrl(url) {
  try {
    const parsed = new URL(url);
    return ['localhost', '127.0.0.1', '[::1]', 'host.docker.internal'].includes(parsed.hostname);
  } catch {
    return false;
  }
}

if (nodeEnv === 'production') {
  for (const name of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'QR_SIGNING_SECRET']) {
    if (!process.env[name] || process.env[name].length < 32 || process.env[name].startsWith('local_dev_')) {
      throw new Error(name + ' must be set to a production secret of at least 32 characters');
    }
  }
  if (!process.env.DATABASE_URL && !(process.env.DB_HOST && process.env.DB_USER && process.env.DB_NAME)) {
    throw new Error('Configure production PostgreSQL before starting the service');
  }
  if (String(process.env.PAYMENT_PROVIDER || 'mock').toLowerCase() === 'mock') {
    throw new Error('PAYMENT_PROVIDER=mock is forbidden in production');
  }
  if (String(process.env.PAYMENT_PROVIDER).toLowerCase() === 'chapa' && (!process.env.CHAPA_SECRET_KEY || !process.env.CHAPA_WEBHOOK_SECRET)) {
    throw new Error('CHAPA_SECRET_KEY and CHAPA_WEBHOOK_SECRET must be set when PAYMENT_PROVIDER=chapa in production');
  }
  if (process.env.AWS_ENDPOINT_URL && isLocalUrl(process.env.AWS_ENDPOINT_URL)) {
    throw new Error('LocalStack AWS_ENDPOINT_URL is forbidden in production');
  }
  if (process.env.AWS_ACCESS_KEY_ID === 'test' || process.env.AWS_SECRET_ACCESS_KEY === 'test') {
    throw new Error('Development test AWS credentials are forbidden in production');
  }
  if ((process.env.DATABASE_URL || '').includes('local_password') || (process.env.DIRECT_DATABASE_URL || '').includes('local_password') || process.env.DB_PASSWORD === 'local_password') {
    throw new Error('Default development database password is forbidden in production');
  }
  if (String(process.env.EMAIL_PROVIDER || 'disabled').toLowerCase() === 'ses' && !process.env.SES_FROM_EMAIL) {
    throw new Error('SES_FROM_EMAIL must be set when EMAIL_PROVIDER=ses in production');
  }
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.length < 10) {
    throw new Error('Development or short ADMIN_PASSWORD is forbidden in production');
  }
}

function buildCorsOrigins(frontendUrl) {
  const raw = process.env.CORS_ORIGINS || '';
  const list = raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  if (frontendUrl && !list.includes(frontendUrl)) {
    list.unshift(frontendUrl);
  }
  return list;
}

function buildDatabaseUrl() {
  if (process.env.DB_HOST && process.env.DB_NAME && process.env.DB_USER) {
    const user = encodeURIComponent(process.env.DB_USER);
    const pass = encodeURIComponent(process.env.DB_PASSWORD || '');
    const host = process.env.DB_HOST;
    const port = process.env.DB_PORT || '5432';
    const name = encodeURIComponent(process.env.DB_NAME);
    return `postgresql://${user}:${pass}@${host}:${port}/${name}`;
  }
  return (
    process.env.DATABASE_URL ||
    'postgresql://postgres:local_password@localhost:5432/Ticket'
  );
}

function buildDirectDatabaseUrl() {
  return process.env.DIRECT_DATABASE_URL || buildDatabaseUrl();
}

export const env = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === 'production',
  isTest: nodeEnv === 'test',
  port: Number(process.env.PORT || 5000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  corsOrigins: buildCorsOrigins(process.env.FRONTEND_URL || 'http://localhost:5173'),
  databaseUrl: buildDatabaseUrl(),
  directDatabaseUrl: buildDirectDatabaseUrl(),
  pgSslRejectUnauthorized: process.env.PG_SSL_REJECT_UNAUTHORIZED !== 'false',
  enableLiveUpdates: process.env.ENABLE_LIVE_UPDATES !== 'false',
  db: {
    host: process.env.DB_HOST || null,
    port: Number(process.env.DB_PORT || 5432),
    name: process.env.DB_NAME || process.env.POSTGRES_DB || 'Ticket',
    user: process.env.DB_USER || process.env.POSTGRES_USER || 'postgres',
    password: process.env.DB_PASSWORD || process.env.POSTGRES_PASSWORD || '',
    poolMax: Number(process.env.DB_POOL_MAX || 10)
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET || 'local_dev_access_secret_only',
    refreshSecret: process.env.JWT_REFRESH_SECRET || 'local_dev_refresh_secret_only',
    accessExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
    refreshExpiry: process.env.JWT_REFRESH_EXPIRY || '7d'
  },
  aws: {
    region: process.env.AWS_REGION || 'us-east-1',
    endpointUrl: process.env.AWS_ENDPOINT_URL || (nodeEnv === 'production' ? undefined : 'http://localhost:4566'),
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test',
    s3TicketBucket: process.env.AWS_S3_TICKET_BUCKET || 'bus-pass-tickets-local',
    s3AssetBucket: process.env.AWS_S3_ASSET_BUCKET || 'bus-pass-assets-local',
    dynamoTable: process.env.AWS_DYNAMODB_TABLE || 'bus-pass-events-local',
    sqsBookingQueueName: process.env.AWS_SQS_QUEUE_NAME || 'bus-pass-booking-queue-local',
    sqsBookingDlqName: process.env.AWS_SQS_BOOKING_DLQ_NAME || 'bus-pass-booking-dlq-local',
    sqsNotificationQueueName:
      process.env.AWS_SQS_NOTIFICATION_QUEUE_NAME || 'bus-pass-notification-queue-local',
    sqsNotificationDlqName:
      process.env.AWS_SQS_NOTIFICATION_DLQ_NAME || 'bus-pass-notification-dlq-local',
    snsTopicName: process.env.AWS_SNS_TOPIC_NAME || 'bus-pass-notifications-local'
  },
  paymentProvider: process.env.PAYMENT_PROVIDER || 'mock',
  defaultCurrency: process.env.DEFAULT_CURRENCY || 'ETB',
  localWorkerFallback: process.env.LOCAL_WORKER_FALLBACK !== 'false',
  logLevel: process.env.LOG_LEVEL || (nodeEnv === 'test' ? 'error' : 'info')
});
