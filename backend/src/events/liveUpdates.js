import { EventEmitter } from 'node:events';
import pg from 'pg';
import { env } from '../config/environment.js';
import { logger } from '../config/logger.js';

// One dedicated connection per Express instance. PostgreSQL delivers after commit.
// Short long-polls work through the HTTP API and never expose notification contents.
const changes = new EventEmitter();
changes.setMaxListeners(0);
let connected = false;

export function startLiveUpdates() {
  if (!env.enableLiveUpdates) {
    return () => Promise.resolve();
  }
  let stopped = false;
  let retry;
  let client;
  async function connect() {
    client = new pg.Client({
      connectionString: env.directDatabaseUrl,
      keepAlive: true,
      ...(env.isProduction ? { ssl: { require: true, rejectUnauthorized: env.pgSslRejectUnauthorized } } : {})
    });
    function disconnected() {
      connected = false;
      if (stopped || retry) return;
      logger.warn('Live updates temporarily unavailable');
      retry = setTimeout(() => { retry = null; connect(); }, 5000);
    }
    client.once('end', disconnected);
    client.on('error', disconnected);
    client.on('notification', event => changes.emit(event.payload));
    try {
      await client.connect();
      await client.query('LISTEN busgo_changes');
      connected = true;
    } catch {
      client.end().catch(() => {});
      disconnected();
    }
  }
  connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    return client ? client.end().catch(() => {}) : Promise.resolve();
  };
}

export function waitForUpdate(key, res) {
  res.set('Cache-Control', 'no-store');
  if (!connected) return res.status(204).end();
  const changed = () => finish(true);
  const timeout = setTimeout(() => finish(false), 11000);
  function cleanup() {
    clearTimeout(timeout);
    changes.off(key, changed);
  }
  function finish(updated) {
    cleanup();
    if (!res.destroyed) res.json({ data: { updated } });
  }
  res.once('close', cleanup);
  changes.once(key, changed);
}
