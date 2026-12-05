import 'dotenv/config';
import pg from 'pg';

if (!process.env.DATABASE_URL) {
  console.warn('[db] DATABASE_URL is not set. Copy .env.example to .env and fill it in.');
}

const ms = (name, fallback) => Number(process.env[name]) || fallback;

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: ms('DB_POOL_MAX', 10),
  // give up quickly instead of waiting forever when the database is down or unreachable
  connectionTimeoutMillis: ms('DB_CONNECT_TIMEOUT_MS', 5000),
  // close connections that sit unused, so a restarted database never leaves stale ones behind
  idleTimeoutMillis: ms('DB_IDLE_TIMEOUT_MS', 30000),
  // the database itself cancels any query that runs too long ...
  statement_timeout: ms('DB_STATEMENT_TIMEOUT_MS', 10000),
  // ... and the app stops waiting shortly after, even if the database never answers
  query_timeout: ms('DB_QUERY_TIMEOUT_MS', 12000),
  keepAlive: true,
});

// Without this handler, a dropped idle connection (database restart, network blip)
// throws an uncaught error and stops the whole website. Now it is only logged;
// the pool throws that connection away and opens a fresh one on the next query.
pool.on('error', (err) => {
  console.error('[db] idle connection lost (the website keeps running):', err.message);
});
