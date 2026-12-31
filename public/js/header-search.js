// Search in the header, added to every page by js/main.js. It finds two things:
//   seals, by OEM number, size or application -> the list of matching seals, on /seal
//   products, by name                         -> the product, on /products
// Enter shows the seals. Typing also suggests products from /data/catalogue.json.
// (The version number below should match the one in js/products.js, so the file is downloaded once.)
const CATALOGUE = '/data/catalogue.json?v=38';
const MAX = 6;
const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg>';
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const header = document.querySelector('.site-header');
if (header) start();

function start() {
  const form = document.createElement('form');
  form.className = 'h-search';
  form.id = 'header-search';
  form.action = '/seal';
  form.setAttribute('role', 'search');
  form.innerHTML = `<div class="h-search-box">
      <button type="submit" aria-label="Search">${ICON}</button>
      <input type="search" name="q" maxlength="100" placeholder="OEM no., size, application" autocomplete="off" aria-label="Search by OEM number, size, application or product name" />
    </div>
    <div class="h-search-list" hidden></div>
    <span class="h-search-status" role="status"></span>`;
  header.append(form);

  // smaller screens: a magnifier button opens the search under the header
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'h-search-toggle';
  toggle.setAttribute('aria-label', 'Search by OEM number, size or application');
  toggle.setAttribute('aria-controls', form.id);
  toggle.setAttribute('aria-expanded', 'false');
  toggle.innerHTML = ICON;
  header.querySelector('.brand').after(toggle);

  const input = form.querySelector('input');
  const list = form.querySelector('.h-search-list');
  const status = form.querySelector('.h-search-status');
  const nav = header.querySelector('.site-nav');
  const term = () => input.value.trim().slice(0, 100);
  const sealHref = (q) => `/seal?q=${encodeURIComponent(q)}`;

  const openPanel = (on) => {
    header.classList.toggle('search-open', on);
    toggle.setAttribute('aria-expanded', on);
    if (on) { nav?.classList.remove('open'); input.focus(); }
  };
  const hideList = () => { list.hidden = true; status.textContent = ''; };
  const close = () => { hideList(); openPanel(false); };

  toggle.addEventListener('click', () => (header.classList.contains('search-open') ? close() : openPanel(true)));
  header.querySelector('.nav-toggle')?.addEventListener('click', close);

  // the catalogue is only downloaded once somebody uses the search
  let loading;
  const load = () => (loading ??= fetch(CATALOGUE)
    .then((res) => { if (!res.ok) throw new Error(res.status); return res.json(); })
    .then((data) => {
      const label = (key, id) => data[key].find((x) => x.id === id)?.label || '';
      return data.products.map((p) => {
        const market = label('markets', p.market);
        const industry = label('industries', p.industry);
        return {
          ...p, market, industry, title: p.name.toLowerCase(),
          // same fields as the search on the Products page
          hay: [p.name, p.label, p.qualifier, p.tagline, p.uses, market, industry, label('categories', p.category)].join(' ').toLowerCase(),
        };
      });
    })
    .catch((err) => { loading = null; throw err; }));

  async function suggest() {
    const q = term();
    if (q.length < 2) return hideList();
    let products;
    try { products = await load(); } catch { return hideList(); } // Enter still works
    if (q !== term() || !form.contains(document.activeElement)) return; // moved on while loading
    const words = q.toLowerCase().split(/\s+/);
    // names starting with the words first, then names containing them, then other matches
    const rank = (p) => (p.title.startsWith(q.toLowerCase()) ? 0 : words.every((w) => p.title.includes(w)) ? 1 : 2);
    const found = products.filter((p) => words.every((w) => p.hay.includes(w))).sort((a, b) => rank(a) - rank(b));
    const sealRow = `<a class="h-search-oem" href="${esc(sealHref(q))}"><i>${ICON}</i>
      <span><b>Find seals for “${esc(q)}”</b><small>By OEM number, size or application</small></span></a>`;
    list.innerHTML = sealRow + (found.length
      ? found.slice(0, MAX).map((p) => `<a href="/products#${esc(p.id)}">
          <img src="${esc(p.image)}" alt="" width="44" height="44" />
          <span><b>${esc(p.name)}</b><small>${esc(p.market)} · ${esc(p.qualifier || p.industry)}</small></span></a>`).join('')
        + `<a class="h-search-all" href="/products?q=${encodeURIComponent(q.slice(0, 60))}#range">See all products for “${esc(q)}” <span aria-hidden="true">&rarr;</span></a>`
      : '');
    list.hidden = false;
    status.textContent = found.length ? `${found.length} matching products` : 'No matching products';
  }

  input.addEventListener('focus', () => { load().catch(() => {}); suggest(); });
  input.addEventListener('input', suggest);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = term();
    if (!q) return input.focus();
    location.href = sealHref(q);
  });

  // arrow keys move through the suggestions, Escape closes them
  form.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const wasPanel = header.classList.contains('search-open');
      if (!wasPanel) input.focus();
      close();
      if (wasPanel) toggle.focus();
      return;
    }
    if (list.hidden || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
    e.preventDefault();
    const stops = [input, ...list.querySelectorAll('a, button')];
    const i = stops.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
    stops[(i + stops.length) % stops.length].focus();
  });
  list.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
  document.addEventListener('pointerdown', (e) => { if (!form.contains(e.target) && !toggle.contains(e.target)) close(); });
  form.addEventListener('focusout', (e) => { if (e.relatedTarget && !form.contains(e.relatedTarget)) hideList(); });
}
