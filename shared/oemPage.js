// The HTML of one OEM number's page, at silverseals.com/<number>-<size>-<application>, so search engines can list it.
// It is public/seal.html with the seal's details already filled in (no JavaScript needed to read it).
import { lookup } from './seals.js';

export const SITE = 'https://silverseals.com';
const NOTE = 'The images, OEM numbers and application are provided for reference purposes only. All rights belong to their respective owners.';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const field = (seal, name) => seal.fields.find(([n]) => n === name)?.[1] || '';
const lines = (text) => text.split('\n').map((t) => t.trim()).filter(Boolean);
// one cell lists several makes with new lines, bars, semicolons or commas (but "12,000 lb" is one value)
const makesOf = (seals) => [...new Set(seals.flatMap((s) => field(s, 'Application').split(/[|;\n]|,(?!\d)/)).map((t) => t.trim()).filter(Boolean))];
const list = (items, max) => items.slice(0, max).join(', ') + (items.length > max ? ' and more' : '');
export const nameOf = (seal) => (field(seal, 'Product Category') || 'Seal')
  .toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase()).replace(/\b(Abs|Od|Oe|Id)\b/g, (w) => w.toUpperCase());

// ---------- The address of each page ----------
const dashes = (s) => s.replace(/[^A-Za-z0-9.]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
const numberPart = (number) => dashes(number.toUpperCase().replace(/\./g, '-')); // "336/F1270" -> 336-F1270
// the first size in the cell: "40x52/62x8,5" -> 40x52/62x8.5 (some sizes use × or the Russian letter for the x)
const readSize = (text) => text.toLowerCase().replace(/[×х*]/g, 'x').replace(/(\d),(?=\d)/g, '$1.')
  .match(/\d[\d./]*(?:\s*x\s*\d[\d./]*)+/)?.[0].replace(/\s+/g, '') || '';
const sizePart = (seal) => dashes(readSize(field(seal, 'Size'))); // in addresses: 40x52-62x8.5
const makesPart = (seals) => makesOf(seals).slice(0, 3)
  .map((m) => dashes(m.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f.]/g, ''))).filter(Boolean).join('-');
// OEM number, size and up to three makes: /90450040-46.15x80x16.5-jcb
export const pathOf = ({ number, seals }) => `/${[numberPart(number), sizePart(seals[0]), makesPart(seals)].filter(Boolean).join('-')}`;

// The OEM number an address belongs to. The number alone also works, and so does an address whose size or makes
// were corrected since; the caller sends those to pathOf(entry). Another number that only begins the same is not matched.
export function findPage(index, pathname) {
  if (pathname.length > 200) return undefined;
  let path;
  try { path = decodeURIComponent(pathname).replace(/^\/+|\/+$/g, ''); } catch { return undefined; }
  const whole = lookup(index, path);
  if (whole) return whole;
  for (let at = path.lastIndexOf('-'); at > 0; at = path.lastIndexOf('-', at - 1)) {
    const entry = lookup(index, path.slice(0, at));
    if (entry && (/^\d[\d.-]*x\d/i.test(path.slice(at + 1)) || pathOf(entry).toLowerCase() === `/${path.toLowerCase()}`)) return entry;
  }
  return undefined;
}

// ---------- The size pages: /size/70x90x10 ----------
const sameSize = (size) => size.replace(/(\.\d*?)0+(?!\d)/g, '$1').replace(/\.(?!\d)/g, ''); // 11.50 = 11.5
const sizeGroups = new WeakMap(); // per index: address part -> { key, size, seals: Map(seal -> its OEM entries), entries: Set }

function sizesOf(index) {
  if (sizeGroups.has(index)) return sizeGroups.get(index);
  const groups = new Map();
  for (const entry of index.values()) for (const seal of entry.seals) {
    const size = sameSize(readSize(field(seal, 'Size')));
    if (!size) continue;
    const key = dashes(size);
    if (!groups.has(key)) groups.set(key, { key, size, seals: new Map(), entries: new Set() });
    const group = groups.get(key);
    group.seals.set(seal, [...(group.seals.get(seal) || []), entry]);
    group.entries.add(entry);
  }
  const { compare } = new Intl.Collator('en', { numeric: true }); // one collator: localeCompare here took 0.7 s
  const order = (a, b) => compare(a.key, b.key);
  const sorted = new Map([...groups.values()].sort(order).map((g) => [g.key, g]));
  sizeGroups.set(index, sorted);
  return sorted;
}
// a size with one OEM number has no page of its own: it would only repeat that number's page
const hasPage = (group) => group.entries.size > 1;
const sizePath = (group) => `/size/${group.key}`;
export const sizePaths = (index) => [...sizesOf(index).values()].filter(hasPage).map(sizePath);

// Makes the lists shared by all pages. The servers call it when they start, so no visitor's request has to do it
// (Cloudflare's free plan allows 10 ms of computing per request, but a full second at the start).
export function preparePages(index) {
  sizesOf(index);
  applicationsOf(index);
}

// What the servers answer for an address: { redirect, status }, { html }, or null when it is not one of these pages.
// template = the text of public/seal.html
export function answerPage(index, pathname, template) {
  if (/^\/size\//i.test(pathname) && pathname.length <= 100) {
    let asked;
    try { asked = decodeURIComponent(pathname.slice(6)).toLowerCase(); } catch { return null; }
    const sizes = sizesOf(index);
    const group = sizes.get(asked) || sizes.get(dashes(sameSize(readSize(asked))));
    if (!group) return null;
    if (!hasPage(group)) return { status: 302, redirect: pathOf([...group.entries][0]) };
    return pathname === sizePath(group) ? { html: renderSizePage(index, group, template) } : { status: 301, redirect: sizePath(group) };
  }
  const entry = findPage(index, pathname);
  if (!entry) return null;
  // one address per number: /90450040 goes to /90450040-46.15x80x16.5-jcb
  return pathname === pathOf(entry) ? { html: renderOemPage(index, entry, template) } : { status: 301, redirect: pathOf(entry) };
}

function renderSizePage(index, group, template) {
  const { size, entries } = group;
  const seals = [...group.seals.keys()];
  const count = new Map();
  seals.forEach((s) => count.set(nameOf(s), (count.get(nameOf(s)) || 0) + 1));
  const name = [...count].sort((a, b) => b[1] - a[1])[0][0]; // the most common kind
  const makes = makesOf(seals);
  const measures = size.split('x');
  const title = `${size} ${name}: ${entries.size} OEM Numbers${makes.length ? ` for ${list(makes, 2)}` : ''} | Silver Seals`;
  const intro = `${seals.length === 1 ? '1 seal' : `${seals.length} seals`} in size ${size} mm`
    + `${measures.length === 3 ? ` (inner diameter ${measures[0]}, outer diameter ${measures[1]}, width ${measures[2]})` : ''}`
    + ` for ${entries.size} OEM numbers${makes.length ? `, used in ${list(makes, 5)}` : ''}.`;
  const cards = [...group.seals].map(([seal, numbers]) => {
    const image = seal.image || seal.design;
    const line = (label, value) => (value ? `<span class="seal-item-line"><span><b>${label}:</b> ${esc(value)}</span></span>` : '');
    return `<article class="seal-item">
        <span class="seal-item-pic">${image ? `<img src="${esc(image)}" alt="${esc(`${nameOf(seal)} ${size}, OEM number ${numbers[0].number}`)}" loading="lazy" width="150" height="150" />` : 'No picture'}</span>
        <div class="seal-item-text"><small>${esc(nameOf(seal))}</small>
          <p class="seal-item-numbers">${numbers.map((e) => `<a href="${pathOf(e)}">${esc(e.number)}</a>`).join(' ')}</p>
          ${line('Application', makesOf([seal]).join(', '))}${line('Position', lines(field(seal, 'Fitting Position')).join(' '))}${line('Material', lines(field(seal, 'Material')).join(' / '))}
        </div>
      </article>`;
  }).join('\n      ');
  // the sizes just before and after this one
  const all = [...sizesOf(index).values()].filter(hasPage);
  const at = all.indexOf(group);
  const near = all.slice(Math.max(0, at - 4), at + 5).filter((g) => g !== group);
  return fillTemplate(template, {
    path: sizePath(group), title, intro, image: seals.map((s) => s.image || s.design).find(Boolean),
    crumb: `Size ${size}`, search: size,
    heading: `${esc(name)} <span>${esc(size)}</span>`,
    results: `<div id="results" class="portal-results"><div class="seal-grid">
      ${cards}
      </div>
      <p class="seal-note">${NOTE}</p>
      </div>
      <nav class="seal-more" aria-label="Similar sizes"><h2>Similar sizes</h2><ul>${
        near.map((g) => `<li><a href="${sizePath(g)}">${esc(g.size)}</a></li>`).join('')}</ul></nav>`,
  });
}

function card(seal, number) {
  const name = nameOf(seal);
  const pictures = [['Product Image', seal.image, name], ['Design', seal.design, `Design drawing of ${name}`]]
    .filter(([, src]) => src)
    .map(([label, src, alt]) => `<figure><figcaption>${label}</figcaption><img src="${esc(src)}" alt="${esc(`${alt}, OEM number ${number}`)}" /></figure>`).join('');
  const fields = seal.fields.map(([label, value]) =>
    `<div${value.length > 40 ? ' class="is-long"' : ''}><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('');
  return `<article class="seal-card">
        <header><div><p>${esc(name)}</p><h2>${esc(number)}</h2></div><a class="btn" href="/enquiry?oem=${encodeURIComponent(number)}">Enquire about this seal</a></header>
        <div class="seal-body">${pictures ? `<div class="seal-pictures">${pictures}</div>` : ''}<dl class="portal-part">${fields}</dl></div>
      </article>`;
}

// Links between the pages help search engines find them: the neighbours in the list with the same application
const groups = new WeakMap(); // index -> application -> entries
function applicationsOf(index) {
  let byApplication = groups.get(index);
  if (!byApplication) {
    groups.set(index, byApplication = new Map());
    for (const e of index.values()) {
      const key = field(e.seals[0], 'Application');
      if (!byApplication.has(key)) byApplication.set(key, []);
      byApplication.get(key).push(e);
    }
  }
  return byApplication;
}
function related(index, entry) {
  const byApplication = applicationsOf(index);
  const key = field(entry.seals[0], 'Application');
  const group = key ? byApplication.get(key) : [entry];
  const at = group.indexOf(entry);
  return Array.from({ length: Math.min(8, group.length - 1) }, (_, i) => group[(at + i + 1) % group.length]);
}

// template = the text of public/seal.html
export function renderOemPage(index, entry, template) {
  const { number, seals } = entry;
  const seal = seals[0];
  const name = nameOf(seal);
  const makes = makesOf(seals);
  const size = lines(field(seal, 'Size')).length === 1 ? field(seal, 'Size') : '';
  const position = lines(field(seal, 'Fitting Position')).join(' ');
  const material = lines(field(seal, 'Material')).join(' / ');

  const title = `${number} ${name}${size ? ` ${size}` : ''}${makes.length ? ` for ${list(makes, 2)}` : ''} | Silver Seals`;
  const intro = `${name} for OEM number ${number}${makes.length ? `, used in ${list(makes, 5)}` : ''}.`
    + `${size ? ` Size ${size}.` : ''}${material ? ` Material ${material}.` : ''}${position && position.length < 60 ? ` Fitting position: ${position}.` : ''}`;
  const more = related(index, entry);
  const sizeGroup = sizesOf(index).get(dashes(sameSize(readSize(field(seal, 'Size')))));
  const results = `<div id="results" class="portal-results">
      ${seals.map((s) => card(s, number)).join('\n      ')}
      <p class="seal-note">${NOTE}</p>
      </div>${sizeGroup && hasPage(sizeGroup) ? `
      <p class="seal-more"><a href="${sizePath(sizeGroup)}">See all seals in size ${esc(sizeGroup.size)}</a></p>` : ''}${more.length ? `
      <nav class="seal-more" aria-label="Related OEM numbers"><h2>More OEM numbers for ${esc(list(makesOf([seal]), 2))}</h2><ul>${
        more.map((e) => `<li><a href="${pathOf(e)}">${esc([e.number, sizePart(e.seals[0])].filter(Boolean).join(' · '))}</a></li>`).join('')}</ul></nav>` : ''}`;

  return fillTemplate(template, {
    path: pathOf(entry), title, intro, image: seal.image || seal.design, crumb: number, search: number, results,
    heading: `${esc(name)} <span>${esc(number)}</span>`,
  });
}

// public/seal.html with the details of one page filled in; heading and results are HTML, the rest is plain text
function fillTemplate(template, { path, title, intro, image, crumb, search, heading, results }) {
  const url = SITE + path;
  const description = `${intro} Send an enquiry to Silver Seals, seal manufacturer in India since 1967.`;
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebPage', '@id': url, url, name: title, description, ...(image && { primaryImageOfPage: SITE + image }) },
      { '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` },
        { '@type': 'ListItem', position: 2, name: 'Products', item: `${SITE}/products` },
        { '@type': 'ListItem', position: 3, name: crumb, item: url },
      ] },
    ],
  };
  const head = `<title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="Silver Seals" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:url" content="${url}" />${image ? `\n  <meta property="og:image" content="${SITE}${esc(image)}" />` : ''}
  <script type="application/ld+json">${JSON.stringify(schema).replace(/</g, '\\u003c')}</script>`;

  // functions as replacements, so a "$" in the data is never treated as a pattern
  const swap = (html, find, put) => {
    if (!find.test(html)) throw new Error(`seal.html no longer contains ${find}`);
    return html.replace(find, () => put);
  };
  let html = template;
  html = swap(html, /<title>.*?<\/title>\s*<meta name="robots" content="noindex" \/>/s, head);
  html = swap(html, /<h1>.*?<\/h1>/s, `<h1>${heading}</h1>`);
  html = swap(html, /<p class="portal-sub">.*?<\/p>/s, `<p class="portal-sub">${esc(intro)}</p>`);
  html = swap(html, /<input id="oem"/, `<input id="oem" value="${esc(search)}"`);
  html = swap(html, /<form id="search-form"/, '<form id="search-form" action="/seal"');
  html = swap(html, /<div id="results" class="portal-results"><\/div>/, results);
  return swap(html, /\s*<script type="module" src="\/js\/seal\.js[^>]*><\/script>/, '');
}
