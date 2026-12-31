// One page for every OEM number and every shared size (/size/70x90x10); OEM numbers are at /<number>-<size>-<application> (the HTML is made by shared/oemPage.js).
import express from 'express';
import { readFile } from 'node:fs/promises';
import { index, search } from './seals.js';
import { answerPage, pathOf } from '../shared/oemPage.js';
import { MAX_QUERY, exactNumber } from '../shared/search.js';

const template = new URL('../public/seal.html', import.meta.url);
const router = express.Router();

// A full OEM number goes to its own page; every other search shows its list of seals on /seal
router.get('/seal', (req, res, next) => {
  const asked = req.query.q ?? req.query.oem; // "oem" is the older name
  const entry = search && typeof asked === 'string' && asked.length <= MAX_QUERY && exactNumber(search, asked);
  return entry ? res.redirect(302, pathOf(entry)) : next();
});

router.use(async (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method)) return next();
  if (!index) return next();
  try {
    const answer = answerPage(index, req.path, await readFile(template, 'utf8'));
    if (!answer) return next();
    if (answer.redirect) return res.redirect(answer.status, answer.redirect);
    res.setHeader('Cache-Control', 'no-cache');
    res.type('html').send(answer.html);
  } catch (err) { next(err); }
});

export default router;
