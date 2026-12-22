// The item master: an Excel (.xlsx) sheet kept in a private AWS S3 bucket, searched by OEM number.
// Settings are in .env (see .env.example). PARTS_FILE reads a local file instead, for testing.
// The first sheet is read; its heading row must have a column with "OEM" in its name.
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { readFile } from 'node:fs/promises';

const MAX_FILE = 25 * 1024 * 1024;
const MAX_UNZIPPED = 200 * 1024 * 1024;
const REFRESH_MS = 10 * 60_000; // a new sheet uploaded to S3 is picked up within 10 minutes
const MAX_RESULTS = 50;

// ---------- AWS S3 download (Signature Version 4) ----------
const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest();
const encodeKey = (key) => key.split('/').map((part) =>
  encodeURIComponent(part).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');

export function signGet({ host, path, region, accessKeyId, secretAccessKey, amzDate, extraHeaders = {} }) {
  const headers = { ...extraHeaders, host, 'x-amz-content-sha256': sha256(''), 'x-amz-date': amzDate };
  const names = Object.keys(headers).sort();
  const signedHeaders = names.join(';');
  const request = ['GET', path, '', names.map((n) => `${n}:${headers[n]}\n`).join(''), signedHeaders, sha256('')].join('\n');
  const date = amzDate.slice(0, 8);
  const scope = `${date}/${region}/s3/aws4_request`;
  const toSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(request)].join('\n');
  const key = [date, region, 's3', 'aws4_request'].reduce((k, part) => hmac(k, part), `AWS4${secretAccessKey}`);
  const signature = hmac(key, toSign).toString('hex');
  delete headers.host; // fetch sets it itself
  headers.authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  return headers;
}

async function download() {
  const env = process.env;
  if (env.PARTS_FILE) return readFile(env.PARTS_FILE);
  const { PARTS_S3_BUCKET: bucket, PARTS_S3_KEY: objectKey, AWS_REGION: region,
    AWS_ACCESS_KEY_ID: accessKeyId, AWS_SECRET_ACCESS_KEY: secretAccessKey } = env;
  if (!bucket || !objectKey || !region || !accessKeyId || !secretAccessKey) return null; // not set up yet
  const dotted = bucket.includes('.'); // dots in a bucket name break the certificate of the usual address
  const host = dotted ? `s3.${region}.amazonaws.com` : `${bucket}.s3.${region}.amazonaws.com`;
  const path = `${dotted ? `/${bucket}` : ''}/${encodeKey(objectKey)}`;
  const amzDate = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const res = await fetch(`https://${host}${path}`, {
    headers: signGet({ host, path, region, accessKeyId, secretAccessKey, amzDate }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error(`S3 answered ${res.status} for the parts file`);
  if (Number(res.headers.get('content-length')) > MAX_FILE) throw new Error('The parts file is larger than 25 MB');
  return Buffer.from(await res.arrayBuffer());
}

// ---------- Reading .xlsx (a zip of XML files) ----------
function unzip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('The parts file is not a valid .xlsx file');
  const files = new Map();
  let at = buf.readUInt32LE(end + 16);
  for (let i = 0; i < buf.readUInt16LE(end + 10); i += 1) {
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    files.set(name, () => {
      const data = buf.subarray(start, start + size);
      return (method === 8 ? zlib.inflateRawSync(data, { maxOutputLength: MAX_UNZIPPED }) : data).toString('utf8');
    });
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return files;
}

const unescapeXml = (s) => s.replace(/&(#x?[0-9a-f]+|amp|lt|gt|quot|apos);/gi, (_, e) => {
  if (e[0] === '#') return String.fromCodePoint(parseInt(e.slice(e[1] === 'x' ? 2 : 1), e[1] === 'x' ? 16 : 10));
  return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e.toLowerCase()];
});
const textOf = (xml) => unescapeXml([...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, '')
  .matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => m[1]).join(''));
const columnIndex = (ref) => [...ref.match(/^[A-Z]+/)[0]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export function readSheet(buf) {
  const files = unzip(buf);
  const shared = files.has('xl/sharedStrings.xml')
    ? [...files.get('xl/sharedStrings.xml')().matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => textOf(m[1])) : [];
  // the first tab as shown in Excel
  const id = files.get('xl/workbook.xml')().match(/<sheet\s[^>]*r:id="([^"]+)"/)[1];
  const rel = files.get('xl/_rels/workbook.xml.rels')().match(/<Relationship\s[^>]*>/g)
    .find((r) => r.includes(`Id="${id}"`));
  const target = rel.match(/Target="([^"]+)"/)[1];
  const sheet = files.get(target.startsWith('/') ? target.slice(1) : `xl/${target}`)();

  const rows = [];
  for (const [, body] of sheet.matchAll(/<row\b[^>]*?(?<!\/)>([\s\S]*?)<\/row>/g)) {
    const row = [];
    for (const [, attrs, inner = ''] of body.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const type = attrs.match(/\bt="(\w+)"/)?.[1];
      const value = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let text = '';
      if (type === 'inlineStr') text = textOf(inner);
      else if (value !== undefined) {
        if (type === 's') text = shared[Number(value)] ?? '';
        else if (type === 'str' || type === 'e') text = unescapeXml(value);
        else text = String(Number(value));
      }
      row[columnIndex(attrs.match(/\br="([A-Z]+\d+)"/)[1])] = text.trim();
    }
    if (row.some(Boolean)) rows.push(row);
  }
  return rows;
}

// ---------- Search ----------
// Spaces, dashes, dots and capitals are ignored: "ab-12 34" finds "AB1234"
export const normalise = (s) => String(s).toUpperCase().replace(/[\s\-._]/g, '');

function buildIndex(rows) {
  const head = rows.findIndex((row, i) => i < 10 && row.some((cell) => /oem/i.test(cell || '')));
  if (head < 0) throw new Error('The parts sheet has no column with "OEM" in its heading');
  const headings = rows[head];
  const oemColumns = headings.flatMap((h, i) => (/oem/i.test(h || '') ? [i] : []));
  const index = new Map();
  for (const row of rows.slice(head + 1)) {
    const record = headings.flatMap((h, i) => (h && row[i] ? [[h, row[i]]] : []));
    // one cell may list several numbers, separated by commas, semicolons or new lines
    const numbers = new Set(oemColumns.flatMap((i) => (row[i] || '').split(/[,;\n]/)).map(normalise).filter(Boolean));
    for (const n of numbers) index.set(n, [...(index.get(n) || []), record]);
  }
  return index;
}

let cache = { at: 0, index: null };
let loading = null;
async function loadIndex() {
  if (cache.index && Date.now() - cache.at < REFRESH_MS) return cache.index;
  loading ??= download()
    .then((buf) => {
      if (buf) cache = { at: Date.now(), index: buildIndex(readSheet(buf)) };
      return cache.index;
    })
    .catch((err) => {
      if (!cache.index) throw err;
      console.error('[parts] refresh failed, still using the previous sheet:', err.message);
      cache.at = Date.now();
      return cache.index;
    })
    .finally(() => { loading = null; });
  return loading;
}

// null = the sheet is not set up yet. Only an exact OEM number matches, so the list cannot be browsed.
export async function findByOem(oem) {
  const index = await loadIndex();
  return index && (index.get(normalise(oem)) || []).slice(0, MAX_RESULTS);
}
