// Serves the site's text files (HTML, CSS, JS, JSON, SVG) gzip-compressed (no extra packages).
// Each file is compressed once and kept in memory until it changes on disk.
// Images and videos are already compressed, so they are left to express.static.
// Anything unusual (no gzip support, missing file, error) simply falls through to express.static.
import fs from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import zlib from 'node:zlib';

const gzip = promisify(zlib.gzip);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
};
const MIN_SIZE = 1024;            // tiny files are not worth compressing
const MAX_SIZE = 5 * 1024 * 1024; // bigger text files are streamed uncompressed by express.static

export function gzipStatic(root, cacheControlFor) {
  const base = path.resolve(root);
  const cache = new Map(); // file -> { mtimeMs, body, etag }

  return async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (!/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return next();
    try {
      const urlPath = decodeURIComponent(req.path);
      if (urlPath.includes('\0') || /(^|[\\/])\./.test(urlPath)) return next(); // no hidden files
      const candidates = urlPath.endsWith('/') ? [urlPath + 'index.html'] : [urlPath, urlPath + '.html'];

      for (const candidate of candidates) {
        const file = path.join(base, candidate);
        if (!file.startsWith(base + path.sep)) return next(); // never leave the public folder
        const type = TYPES[path.extname(file).toLowerCase()];
        if (!type) continue;
        let stat;
        try { stat = await fs.stat(file); } catch { continue; }
        if (!stat.isFile() || stat.size < MIN_SIZE || stat.size > MAX_SIZE) return next();

        let entry = cache.get(file);
        if (!entry || entry.mtimeMs !== stat.mtimeMs) {
          const body = await gzip(await fs.readFile(file), { level: 6 });
          entry = { mtimeMs: stat.mtimeMs, body, etag: `W/"gz-${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"` };
          cache.set(file, entry);
        }

        res.setHeader('Content-Type', type);
        res.setHeader('Content-Encoding', 'gzip');
        res.setHeader('Vary', 'Accept-Encoding');
        res.setHeader('ETag', entry.etag);
        res.setHeader('Last-Modified', stat.mtime.toUTCString());
        res.setHeader('Cache-Control', cacheControlFor(file));
        if (req.fresh) return res.status(304).end();
        res.setHeader('Content-Length', entry.body.length);
        return req.method === 'HEAD' ? res.end() : res.end(entry.body);
      }
      next();
    } catch {
      next(); // bad URL encoding or a read error: let express.static deal with it
    }
  };
}
