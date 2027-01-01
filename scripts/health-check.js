import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

const args = process.argv.slice(2);
const prodFlag = args.includes('--prod') || Boolean(process.env.HEALTHCHECK_BASE_URL);
const baseUrl = (process.env.HEALTHCHECK_BASE_URL || '').replace(/\/+$/, '');

const BACKEND_URL = baseUrl
  ? `${baseUrl}/api/v1/health?strict=true`
  : `http://localhost:${process.env.PORT || 5000}/api/v1/health`;
const FRONTEND_URL = baseUrl ? `${baseUrl}/` : process.env.FRONTEND_URL || 'http://localhost:5173';
const LOCALSTACK_URL = `${process.env.AWS_ENDPOINT_URL || 'http://localhost:4566'}/_localstack/health`;

async function probe(name, url) {
  const start = Date.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const latencyMs = Date.now() - start;
    const text = await res.text();
    let body = text;
    try {
      body = JSON.parse(text);
    } catch {
      body = text.slice(0, 120);
    }
    return { name, url, ok: res.ok, status: res.status, latencyMs, body };
  } catch (err) {
    return { name, url, ok: false, error: err.message, latencyMs: Date.now() - start };
  }
}

const targets = [
  probe('backend-api', BACKEND_URL),
  probe('frontend-ui', FRONTEND_URL)
];

if (!prodFlag) {
  targets.unshift(probe('localstack', LOCALSTACK_URL));
}

const results = await Promise.all(targets);

console.log(JSON.stringify({ timestamp: new Date().toISOString(), mode: prodFlag ? 'production' : 'local', checks: results }, null, 2));

if (results.some((r) => !r.ok)) {
  process.exitCode = 1;
}
