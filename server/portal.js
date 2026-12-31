// Customer login and the seal search.
import crypto from 'node:crypto';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { rateLimit } from './rateLimit.js';
import { findByOem } from './parts.js';
import { search } from './seals.js';
import { answerSearch } from '../shared/search.js';

const view = path.join(path.dirname(fileURLToPath(import.meta.url)), 'views', 'parts.html');
const COOKIE = 'ss_session';
const SESSION_MS = 8 * 60 * 60_000;
// without SESSION_SECRET a new one is made at each start, so a restart signs everyone out
const secret = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const sign = (value) => crypto.createHmac('sha256', secret).update(value).digest('base64url');
const same = (a, b) => crypto.timingSafeEqual(
  crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest());

function signedIn(req) {
  const token = (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [expires, signature] = (token || '').split('.');
  return Boolean(signature) && same(signature, sign(expires)) && Number(expires) > Date.now();
}
const cookie = (req, value, maxAge) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${req.secure ? '; Secure' : ''}`;

const router = express.Router();
const noStore = (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); };

router.get(['/login', '/login.html'], (req, res, next) => (signedIn(req) ? res.redirect(302, '/parts') : next()));

router.get('/parts', noStore, (req, res) => (signedIn(req) ? res.sendFile(view, { cacheControl: false }) : res.redirect(302, '/login')));

router.post('/api/login', noStore, rateLimit({
  windowMs: 10 * 60_000,
  max: 10,
  message: 'Too many login attempts. Please wait a few minutes and try again.',
}), (req, res) => {
  const { PORTAL_EMAIL, PORTAL_PASSWORD } = process.env;
  if (!PORTAL_EMAIL || !PORTAL_PASSWORD) return res.status(503).json({ ok: false, error: 'Login is not available yet.' });
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const emailOk = same(email, PORTAL_EMAIL.toLowerCase());
  const passwordOk = same(String(req.body?.password ?? ''), PORTAL_PASSWORD);
  if (!emailOk || !passwordOk) return res.status(401).json({ ok: false, error: 'Wrong email or password.' });
  const expires = String(Date.now() + SESSION_MS);
  res.setHeader('Set-Cookie', cookie(req, `${expires}.${sign(expires)}`, SESSION_MS / 1000));
  res.json({ ok: true });
});

router.post('/api/logout', noStore, (req, res) => {
  res.setHeader('Set-Cookie', cookie(req, '', 0));
  res.json({ ok: true });
});

// Seal search by OEM number, size or application, open to everyone (shared/search.js)
router.get('/api/seals', noStore, rateLimit({
  windowMs: 10 * 60_000,
  max: 200,
  message: 'You have searched many times in a short time. Please wait a few minutes and try again.',
}), (req, res) => {
  if (!search) return res.status(503).json({ ok: false, error: 'The seal list is not available right now. Please try again later.' });
  const { status, body } = answerSearch(search, req.query);
  return res.status(status).json(body);
});

// Customer portal: every column
router.get('/api/parts', noStore, (req, res) => {
  if (!signedIn(req)) return res.status(401).json({ ok: false, error: 'Please log in again.' });
  return answer(req, res, findByOem);
});

async function answer(req, res, find) {
  const oem = String(req.query.oem ?? '').trim();
  if (!oem || oem.length > 100) return res.status(400).json({ ok: false, error: 'Please enter an OEM number.' });
  try {
    const results = await find(oem);
    if (!results) return res.status(503).json({ ok: false, error: 'The parts list has not been added yet. Please check back soon.' });
    res.json({ ok: true, results });
  } catch (err) {
    console.error('[parts] search failed:', err.message);
    res.status(503).json({ ok: false, error: 'The parts list cannot be opened right now. Please try again later.' });
  }
}

export default router;
