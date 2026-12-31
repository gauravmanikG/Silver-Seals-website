// The search over all seals: by OEM number, size, application, or a mix ("BMW 70x90x10", "John Deere wheel hub").
// Used by the Cloudflare site (worker/) and the Node server (server/).
import { lookup, normalise } from './seals.js';
import { nameOf, pathOf } from './oemPage.js';

export const PAGE_SIZE = 24;
export const MAX_QUERY = 100;
const TEXT_FIELDS = ['Application', 'Product Category', 'Fitting Position', 'Material', 'Model', 'Segment', 'Region'];
const SKIP = new Set(['FOR', 'THE', 'OF', 'AND', 'IN', 'SIZE', 'OEM', 'NO', 'NUMBER', 'MM']);
const SAME_AS = { VW: 'VOLKSWAGEN', CAT: 'CATERPILLAR', TRACTOR: 'AGRICULTURAL', CAR: 'AUTOMOTIVE' };

const field = (seal, name) => seal.fields.find(([n]) => n === name)?.[1] || '';
// capitals, no accents (CITROËN = CITROEN), one kind of "x" (some sizes use × or the Russian letter), decimal points
const fold = (s) => (/^[ -)+-~]*$/.test(s) && !/\d,\d/.test(s) ? s.toUpperCase() : s.toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[×Х*]/g, 'X').replace(/(\d),(?=\d)/g, '$1.'));
const single = (word) => (word.length > 3 && /[^S]S$/.test(word) ? word.slice(0, -1) : word); // SEALS = SEAL
// "O-RING" gives O, RING and ORING
const wordsOf = (text) => fold(text).split(/[^A-Z0-9-]+/)
  .flatMap((w) => (w.includes('-') ? [...w.split('-'), w.replace(/-/g, '')] : [w])).filter(Boolean).map(single);

// up to four digits before the point, so part numbers such as 3015275X1 are not taken for sizes
const NUM = String.raw`\d{1,4}(?:\.\d+)?`;
const DIM = `${NUM}(?:\\s*\\/\\s*${NUM})*`; // one measure, which may have two values: 10/12
const SIZE = `(?<![A-Z0-9.])${DIM}(?:\\s*X\\s*${DIM}){1,3}(?![A-Z0-9])`;
const SIZES = new RegExp(SIZE, 'g');
const NUMS = new RegExp(NUM, 'g');
const hasSize = (text) => text.search(SIZES) >= 0;
const measures = (size) => size.split('X').map((d) => d.split('/').map(Number));
// the size asked for may leave out the last measures: 70x90 finds 70x90x10
const fits = (asked, size) => asked.length <= size.length && asked.every((d, i) => d.some((v) => size[i].includes(v)));

// The filter buttons above the results. The Excel writes the same type in many ways ("VALVE STEM SEALS", "Valve Stem",
// "VALVE STEAM SEAL"), so each seal gets the first type that fits its Product Category.
const TYPES = [
  ['kits', 'Seal & Repair Kits', /\bKITS?\b/],
  ['gaskets', 'Gaskets', /GASKET/],
  ['valve-stem-seals', 'Valve Stem Seals', /VALVE/],
  ['cassette-seals', 'Cassette Seals', /CASSETTE/],
  ['combi-seals', 'Combi Seals', /COMBI/],
  ['o-rings', 'O-Rings', /O-?\s?RING/],
  ['hub-seals', 'Hub & Wheel Seals', /\bHUI?B\b|WHEEL/],
  ['fork-seals', 'Front Fork Seals', /FORK/],
  ['oil-seals', 'Oil Seals', /SEAL/],
  ['abs-rings', 'ABS Rings', /ABS/],
  ['washers', 'Washers', /WASHER/],
  ['spacers', 'Spacers, Shims & Circlips', /SPACER|SHIM|CIRCLIP/],
  ['other', 'Other Parts', /^/],
];
const typeOf = (seal) => TYPES.find(([, , fits]) => fits.test(field(seal, 'Product Category').toUpperCase()))[0];

export function buildSearch(index, seals) {
  const numbers = new Map(seals.map((s) => [s, []]));
  for (const [key, { number, seals: list }] of index) for (const s of list) numbers.get(s).push({ key, number });
  const vocabulary = new Map(); // word -> the rows that have it, so a search does not read through every seal
  // the same few values repeat in many seals: work each one out once
  const known = new Map();
  const words1 = (text) => known.get(text) || known.set(text, wordsOf(text)).get(text);
  const rows = seals.map((seal) => {
    const words = new Set(TEXT_FIELDS.flatMap((name) => words1(field(seal, name))));
    for (const [short, long] of Object.entries(SAME_AS)) if (words.has(short)) words.add(long);
    const sizes = (fold(field(seal, 'Size')).match(SIZES) || []).map(measures);
    if (!sizes.length) {
      const own = ['ID', 'OD', 'WIDTH'].map((n) => (fold(field(seal, n)).match(NUMS) || []).map(Number));
      if (own[0].length && own[1].length) sizes.push(own);
    }
    const cross = field(seal, 'Cross Ref. + Ref. No. (Sequence Matched)').split(/[;,|\n]/).map(normalise);
    const row = { seal, type: typeOf(seal), numbers: numbers.get(seal), sizes, codes: `|${[...numbers.get(seal).map((n) => n.key), ...cross].join('|')}|` };
    for (const w of words) {
      if (!vocabulary.has(w)) vocabulary.set(w, new Set());
      vocabulary.get(w).add(row);
    }
    return row;
  });
  // smallest first; seals without a size at the end
  const at = (row, i) => row.sizes[0]?.[i]?.[0] ?? Infinity;
  const by = (i) => (a, b) => (at(a, i) === at(b, i) ? 0 : at(a, i) - at(b, i));
  rows.sort((a, b) => by(0)(a, b) || by(1)(a, b) || by(2)(a, b));
  return { index, rows, vocabulary };
}

// one word of the search -> a test for a row
function wordTest(word, vocabulary) {
  const tests = [];
  const code = normalise(word);
  if (/\d/.test(code) && code.length >= 4) tests.push((r) => r.codes.includes(code));
  if (/^\d{1,3}(\.\d+)?$/.test(word)) { // a single measure: inner or outer diameter
    const n = Number(word);
    tests.push((r) => r.sizes.some((s) => s[0].includes(n) || s[1].includes(n)));
  }
  const parts = word.split(/[^A-Z0-9]+/).filter(Boolean).map((w) => SAME_AS[w] || SAME_AS[single(w)] || single(w));
  // a known word must match as a whole (MAN is not MANUAL); an unfinished one matches the beginning (MERC)
  if (parts.length && !/^[\d.]+$/.test(word)) {
    const having = parts.map((w) => (vocabulary.has(w) ? [vocabulary.get(w)] : [...vocabulary].filter(([known]) => known.startsWith(w)).map(([, rows]) => rows)));
    tests.push((r) => having.every((sets) => sets.some((rows) => rows.has(r))));
  }
  return (r) => tests.some((t) => t(r));
}

function run({ rows, vocabulary }, text) {
  const asked = [];
  const rest = text.replace(SIZES, (size) => { asked.push(measures(size)); return ' '; });
  const words = rest.split(/\s+/).filter((w) => /[A-Z0-9]/.test(w) && !SKIP.has(w)).map((w) => wordTest(w, vocabulary));
  if (!asked.length && !words.length) return [];
  return rows.filter((r) => asked.every((a) => r.sizes.some((s) => fits(a, s))) && words.every((t) => t(r)));
}

const clean = (q) => fold(q).replace(/(\d)\s*MM(?![A-Z0-9])/g, '$1').trim();
// "70 90 10" and "70-90-10" are sizes too, when the second number is the larger one
const spaced = (text) => text.replace(new RegExp(`(?<![A-Z0-9./-])(\\d{1,3}(?:\\.\\d+)?)([ -]+)(\\d{1,3}(?:\\.\\d+)?)[ -]+(${NUM})(?![A-Z0-9./-])`),
  (all, a, _, b, c) => (Number(a) < Number(b) ? `${a}X${b}X${c}` : all));

// The page of the OEM number, when the search is exactly one number we have
export function exactNumber(search, q) {
  const text = clean(q);
  if (hasSize(text) && run(search, text).length) return null;
  if (/^[\d. ]+$/.test(text) && spaced(text) !== text && run(search, spaced(text)).length) return null;
  return lookup(search.index, q) || null;
}

export function findAll(search, q) {
  const text = clean(q);
  const asSize = spaced(text);
  let found = asSize !== text ? run(search, asSize) : [];
  const code = normalise(text);
  // part of an OEM number, also when it is typed with spaces
  if (!found.length && /\d/.test(code) && code.length >= 4 && !hasSize(text)) {
    const starts = search.rows.filter((r) => r.codes.includes(`|${code}`));
    found = [...starts, ...search.rows.filter((r) => r.codes.includes(code) && !starts.includes(r))];
  }
  return found.length ? found : run(search, text);
}

// One page of results, with only what the result cards show
export function searchPage(search, q, page, type) {
  const all = findAll(search, q);
  const count = new Map();
  for (const r of all) count.set(r.type, (count.get(r.type) || 0) + 1);
  // the types in these results, the largest first; a type that is not among them shows everything
  const types = TYPES.filter(([id]) => count.has(id)).map(([id, label]) => ({ id, label, count: count.get(id) })).sort((a, b) => b.count - a.count);
  const chosen = count.has(type) ? type : '';
  const found = chosen ? all.filter((r) => r.type === chosen) : all;
  const code = normalise(q);
  return {
    all: all.length,
    types,
    type: chosen,
    total: found.length,
    more: found.length > page * PAGE_SIZE,
    results: found.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ seal, numbers }) => {
      const number = (code.length >= 4 && numbers.find((n) => n.key.includes(code))) || numbers[0];
      return {
        name: nameOf(seal),
        number: number?.number || field(seal, 'OEM No.').slice(0, 60),
        href: number ? pathOf(search.index.get(number.key)) : '',
        size: field(seal, 'Size').split('\n')[0].slice(0, 40),
        application: field(seal, 'Application').split(/[\n|]/).map((t) => t.trim()).filter(Boolean).join(', '),
        position: field(seal, 'Fitting Position').replace(/\s*\n\s*/g, ' ').slice(0, 60),
        image: seal.image || seal.design,
      };
    }),
  };
}

// The answer of /api/seals?q=...&page=...&type=...
export function answerSearch(search, params) {
  const q = String(params.q ?? '').trim();
  const page = Number(params.page ?? 1);
  if (!q || q.length > MAX_QUERY) return { status: 400, body: { ok: false, error: 'Please enter an OEM number, size or application.' } };
  if (!Number.isInteger(page) || page < 1 || page > 1000) return { status: 400, body: { ok: false, error: 'This page of results does not exist.' } };
  return { status: 200, body: { ok: true, ...searchPage(search, q, page, params.type) } };
}
