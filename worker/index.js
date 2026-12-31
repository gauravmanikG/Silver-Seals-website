// The small part of the site that cannot be plain files, for Cloudflare Workers:
//   /<OEM number>-<size>-<application>    the page of each OEM number, /size/70x90x10 for each shared size, and /seal?q=... which leads to it
//   /api/seals       the seal search by OEM number, size or application
//   /api/enquiries   emails the enquiry form to sales
//   /login, /parts   the customer login
// Everything else is served straight from public/ (see wrangler.jsonc).
import crypto from 'node:crypto';
import seals from '../server/data/seals.json';
import sealPage from '../public/seal.html';
import partsPage from '../server/views/parts.html';
import { NOT_SENT, buildEnquiryEmail, readEnquiry } from '../shared/enquiry.js';
import { answerPage, pathOf, preparePages } from '../shared/oemPage.js';
import { MAX_QUERY, answerSearch, buildSearch, exactNumber } from '../shared/search.js';
import { indexSeals } from '../shared/seals.js';
import { mailer } from './mail.js';

const index = indexSeals(seals);
const search = buildSearch(index, seals);
preparePages(index);
for (const q of ['70x90x10', 'john deere oil seal']) answerSearch(search, { q }); // the first searches are slow: run them now, not for a visitor
const COOKIE = 'ss_session';
const SESSION_MS = 8 * 60 * 60_000;
const MAX_BODY = 100 * 1024;
const SAFE = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'SAMEORIGIN',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

const json = (status, body, headers = {}) => Response.json(body, { status, headers: { ...SAFE, 'Cache-Control': 'no-store', ...headers } });
const page = (html, cache) => new Response(html, { headers: { ...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cache } });
const go = (status, to) => new Response(null, { status, headers: { ...SAFE, Location: to, 'Cache-Control': status === 301 ? 'public, max-age=3600' : 'no-store' } });

const tooMany = async (limiter, request) =>
  limiter && !(await limiter.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' })).success;

async function readJson(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try { const body = JSON.parse(text); return body && typeof body === 'object' ? body : null; } catch { return null; }
}

// ---------- Customer login ----------
const sign = (secret, value) => crypto.createHmac('sha256', secret).update(value).digest('base64url');
const digest = (s) => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));
const cookie = (url, value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${url.protocol === 'https:' ? '; Secure' : ''}`;

function signedIn(request, env) {
  if (!env.SESSION_SECRET) return false;
  const token = (request.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [expires, signature] = (token || '').split('.');
  return Boolean(signature) && same(signature, sign(env.SESSION_SECRET, expires)) && Number(expires) > Date.now();
}

async function login(request, env, url) {
  if (await tooMany(env.LOGIN_LIMIT, request)) return json(429, { ok: false, error: 'Too many login attempts. Please wait a few minutes and try again.' });
  if (!env.PORTAL_EMAIL || !env.PORTAL_PASSWORD || !env.SESSION_SECRET) return json(503, { ok: false, error: 'Login is not available yet.' });
  const body = await readJson(request);
  const emailOk = same(String(body?.email ?? '').trim().toLowerCase(), env.PORTAL_EMAIL.toLowerCase());
  const passwordOk = same(String(body?.password ?? ''), env.PORTAL_PASSWORD);
  if (!emailOk || !passwordOk) return json(401, { ok: false, error: 'Wrong email or password.' });
  const expires = String(Date.now() + SESSION_MS);
  return json(200, { ok: true }, { 'Set-Cookie': cookie(url, `${expires}.${sign(env.SESSION_SECRET, expires)}`, SESSION_MS / 1000) });
}

// ---------- Enquiry form ----------
async function enquiry(request, env) {
  if (await tooMany(env.ENQUIRY_LIMIT, request)) {
    return json(429, { ok: false, error: 'You have sent several enquiries in a short time. Please wait a few minutes and try again.' });
  }
  const body = await readJson(request);
  if (!body) return json(400, { ok: false, error: 'The request could not be understood.' });
  // Honeypot: real users never fill the hidden "website" field, bots often do
  if (body.website) return json(201, { ok: true });
  const { data, errors } = readEnquiry(body);
  if (errors) return json(400, { ok: false, errors });

  // Nothing is stored, so the visitor only sees "thank you" once the mail server has accepted the email
  try {
    await mailer(env).sendMail(buildEnquiryEmail(data, { sender: env.SMTP_USER, recipients: env.ENQUIRY_TO }));
    return json(201, { ok: true });
  } catch (err) {
    console.error('[enquiries] email not sent:', err.message);
    return json(502, { ok: false, error: NOT_SENT });
  }
}

async function api(request, env, url) {
  const route = `${request.method} ${url.pathname}`;
  if (route === 'POST /api/enquiries') return enquiry(request, env);
  if (route === 'POST /api/login') return login(request, env, url);
  if (route === 'POST /api/logout') return json(200, { ok: true }, { 'Set-Cookie': cookie(url, '', 0) });
  if (route === 'GET /api/health') return json(200, { ok: true, website: 'running', email: env.SMTP_USER && env.SMTP_PASS ? 'configured' : 'not configured' });
  if (route === 'GET /api/seals') {
    const { status, body } = answerSearch(search, Object.fromEntries(url.searchParams));
    return json(status, body);
  }
  return json(404, { ok: false, error: 'Not found' });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname.startsWith('/api/')) return api(request, env, url);
    if (request.method !== 'GET' && request.method !== 'HEAD') return env.ASSETS.fetch(request);

    if (pathname === '/login') return signedIn(request, env) ? go(302, '/parts') : env.ASSETS.fetch(request);
    if (pathname === '/parts') return signedIn(request, env) ? page(partsPage, 'no-store') : go(302, '/login');
    if (pathname === '/seal') {
      // a full OEM number goes to its own page; every other search shows its list of seals on /seal
      const asked = url.searchParams.get('q') ?? url.searchParams.get('oem') ?? ''; // "oem" is the older name
      const found = asked.length <= MAX_QUERY && exactNumber(search, asked);
      return found ? go(302, pathOf(found)) : env.ASSETS.fetch(request);
    }

    const answer = answerPage(index, pathname, sealPage);
    if (answer?.redirect) return go(answer.status, answer.redirect);
    if (answer) return page(answer.html, 'public, max-age=0, must-revalidate');
    const missing = await env.ASSETS.fetch(new URL('/404', url));
    return new Response(missing.body, { status: 404, headers: { ...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' } });
  },
};
