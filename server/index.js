import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import enquiryRoutes from './routes/enquiries.js';
import { startEnquiryMailRetry } from './enquiryMail.js';
import { rateLimit } from './rateLimit.js';
import { gzipStatic } from './compress.js';
import portal from './portal.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(__dirname, '..', 'public');

// ---------- Safety net: log problems instead of dying silently ----------
// A rejected promise nobody handled: log it, keep serving.
process.on('unhandledRejection', (reason) => {
  console.error('[server] unhandled promise rejection (still running):', reason);
});
// A thrown error nobody caught leaves the process in an unknown state, so we log it and
// exit cleanly; server/supervisor.js (used by `npm start`) starts a fresh copy within a second.
process.on('uncaughtException', (err) => {
  console.error('[server] uncaught exception, restarting:', err);
  try { shutdown(1); } catch { process.exit(1); } // e.g. if it happens before the server has started
});

const app = express();
app.disable('x-powered-by');

// Behind a reverse proxy (Nginx, IIS, Cloudflare, Render...) set TRUST_PROXY=1 in .env,
// so each visitor's real IP is used for rate limiting and stored with enquiries.
if (process.env.TRUST_PROXY) {
  const value = process.env.TRUST_PROXY;
  app.set('trust proxy', /^\d+$/.test(value) ? Number(value) : value);
}

// Basic browser security headers on every response
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// The 3D gallery is hidden for now. Set to true to show it again
// (also set SHOW_GALLERY = true in public/js/main.js).
const SHOW_GALLERY = false;
if (!SHOW_GALLERY) {
  app.use(['/gallery', '/gallery.html'], (req, res) => res.redirect(302, '/legacy'));
}

// The Heritage page is now called Legacy; old addresses still work
app.get(['/heritage', '/heritage.html'], (req, res) => res.redirect(301, '/legacy'));

// Addresses from the previous (Wix) website that search engines still list: send them to the matching new page
const OLD_ADDRESSES = {
  '/about': ['/aboutus', '/about-us', '/ceo-message', '/know-more'],
  '/enquiry': ['/contact-us', '/request-catalogue'],
  '/products': ['/sealrings', '/o-rings', '/category/:name', '/product-page/:name'],
};
for (const [page, old] of Object.entries(OLD_ADDRESSES)) {
  app.get(old, (req, res) => res.redirect(301, page));
}

// ---------- API ----------
app.use('/api', rateLimit({ windowMs: 60_000, max: 60, message: 'Too many requests. Please wait a minute and try again.' }));
app.use(express.json({ limit: '100kb' }));

// Health check. The database answer is reused for 10 seconds, so frequent checks
// (uptime monitors, or someone hammering it) never tie up database connections.
let health = { at: 0, ok: false, pending: null };
async function databaseOk() {
  if (Date.now() - health.at < 10_000) return health.ok;
  health.pending ??= pool.query('SELECT 1')
    .then(() => true, () => false)
    .then((ok) => { health = { at: Date.now(), ok, pending: null }; return ok; });
  return health.pending;
}
app.get('/api/health', async (req, res) => {
  const ok = await databaseOk();
  res.setHeader('Cache-Control', 'no-store');
  res.status(ok ? 200 : 503).json({ ok, website: 'running', database: ok ? 'connected' : 'not connected' });
});

app.use('/api/enquiries', rateLimit({
  windowMs: 10 * 60_000,
  max: 5,
  message: 'You have sent several enquiries in a short time. Please wait a few minutes and try again.',
}), enquiryRoutes);

// Customer login and OEM number search (server/portal.js)
app.use(portal);

// Unknown API routes return JSON
app.use('/api', (req, res) => res.status(404).json({ ok: false, error: 'Not found' }));

// ---------- Pages and files ----------
// Clean page addresses: /about serves about.html, and old .html links move to the clean address
app.get(/\.html$/, (req, res) => {
  // one leading slash only, so the redirect can never point to another website
  const clean = req.path.replace(/^[\/\\]+/, '/').replace(/(index)?\.html$/, '');
  const query = req.originalUrl.slice(req.path.length);
  res.redirect(301, clean + query);
});

// How long browsers may keep each kind of file before checking again
function cacheControlFor(file) {
  const rel = path.relative(publicDir, file).split(path.sep).join('/');
  if (rel.endsWith('.html')) return 'no-cache';                        // pages: always check for a newer version
  if (rel.startsWith('assets/')) return 'public, max-age=86400';        // images, videos, logos: 1 day
  return 'public, max-age=600';                                       // CSS, JS, data: 10 minutes
}

app.use(gzipStatic(publicDir, cacheControlFor));
app.use(express.static(publicDir, {
  extensions: ['html'],
  setHeaders: (res, file) => res.setHeader('Cache-Control', cacheControlFor(file)),
}));

app.use((req, res) => res.status(404).sendFile(path.join(publicDir, '404.html')));

// ---------- Last-resort error handler ----------
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err); // too late to send a clean reply; Express closes the connection
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error('[server] request failed:', req.method, req.originalUrl, err);
  const message = status === 413 ? 'That request is too large.'
    : status < 500 ? 'The request could not be understood.'
    : 'Something went wrong';
  res.status(status).json({ ok: false, error: message });
});

// ---------- Start ----------
const port = Number(process.env.PORT) || 3000;
// HOST=127.0.0.1 on the server: only Nginx (on the same machine) can reach Node directly
const host = process.env.HOST || undefined;
const server = app.listen(port, host, () => {
  console.log(`Silver Seals website running at http://${host || 'localhost'}:${port}`);
  startEnquiryMailRetry();
});
server.on('error', (err) => {
  console.error(`[server] could not start on port ${port}:`, err.message);
  process.exit(1);
});

// Slow or stuck connections are cut off instead of piling up
server.requestTimeout = 30_000;   // a whole request must arrive within 30 s
server.headersTimeout = 20_000;   // request headers within 20 s (stops "slowloris" attacks)
server.keepAliveTimeout = 65_000; // longer than common proxy timeouts, avoids random 502s behind a proxy

// ---------- Clean shutdown ----------
// On stop/restart: finish the requests in progress, close database connections, then exit.
let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  console.log('[server] shutting down...');
  setTimeout(() => process.exit(code), 10_000).unref(); // never hang longer than 10 s
  server.close(() => {
    pool.end().catch(() => {}).finally(() => process.exit(code));
  });
  server.closeIdleConnections?.();
}
process.on('SIGTERM', () => shutdown(0));
process.on('SIGINT', () => shutdown(0));
