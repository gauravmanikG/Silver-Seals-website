// Writes public/sitemap-oem.xml: the list of all OEM number and size pages for Google.
// Runs by itself before every Cloudflare preview and deploy (see wrangler.jsonc).
import { readFileSync, writeFileSync } from 'node:fs';
import { indexSeals } from '../shared/seals.js';
import { pathOf, SITE, sizePaths } from '../shared/oemPage.js';

const at = (p) => new URL(p, import.meta.url);
const index = indexSeals(JSON.parse(readFileSync(at('../server/data/seals.json'), 'utf8')));
const sizes = sizePaths(index);
const urls = [...[...index.values()].map(pathOf), ...sizes].map((path) => `  <url><loc>${SITE}${path}</loc></url>`);
if (urls.length > 50_000) throw new Error('A sitemap may list 50,000 pages at most: split it in two.');
writeFileSync(at('../public/sitemap-oem.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`);
console.log(`sitemap-oem.xml: ${urls.length - sizes.length} OEM number pages, ${sizes.length} size pages`);
