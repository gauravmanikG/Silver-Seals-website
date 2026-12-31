// Products page. Everything in the range is drawn from /data/catalogue.json:
//   markets    -> the market cards and the market tabs (the main split of the range)
//   industries -> the "Vehicle industry" filter
//   categories -> the "Product type" filter
//   products   -> the cards; each product names its market, industry and category by id
// To add a product: add it to catalogue.json and put its picture where its "image" points.
// Industry and product type allow several choices at once.
// The filters live in the address (?market=european&industry=hcv,lcv&type=gaskets&q=abs),
// and an open product in the hash (#eu-abs-rings-hcv), so any view can be linked to.
// (The fade-in of "reveal" elements is handled by js/main.js.)

const $ = (id) => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const state = { market: '', industry: [], category: [], q: '', group: 'market' };
let data, byId, visibleList = [], current = null, cardIO;

// ---------- small lookups ----------
const market = (id) => data.markets.find((m) => m.id === id);
const industry = (id) => data.industries.find((i) => i.id === id);
const category = (id) => data.categories.find((c) => c.id === id);
const forLine = (p) => p.qualifier || industry(p.industry).label;
const enquiryName = (p) => (p.all ? p.label : `${market(p.market).label} · ${p.label}`);
const enquiryHref = (p) => `/enquiry?product=${encodeURIComponent(enquiryName(p))}`;
// the name beside the short code, without repeating it ("APAC" + "Region", not "APAC" + "APAC Region")
const afterCode = (m, name) => esc(name.startsWith(`${m.code} `) ? name.slice(m.code.length + 1) : name);
const mtag = (m) => `<span class="p-mtag" data-market="${m.id}"><b>${m.code}</b>${afterCode(m, m.label)}</span>`;

const mtags = (p, id = '') => `<span class="p-mtags"${id}>${p.all.map((r) => {
  const m = market(r);
  const name = m.label.replace(' Region', '');
  // when the name is the code itself (APAC), the badge alone is enough
  return `<span class="p-mtag" data-market="${m.id}"${name === m.code ? ' style="padding-right:2px"' : ''}><b>${m.code}</b>${name === m.code ? '' : esc(name)}</span>`;
}).join('')}</span>`;

// ---------- bearing seals: one shared card when no region is chosen ----------
// Each region has its own bearing seal entry. With "All markets" they show as a single card
// carrying every region's tag; inside a region, that region's own entry shows as usual.
const isBearing = (p) => p.category === 'bearing-seals';
function combine(list) {
  if (!list.some(isBearing)) return list;
  const every = data.products.filter(isBearing);
  const base = every.find((p) => p.industry === 'multi') || every[0]; // the general-purpose wording
  const shared = { ...base, label: base.name, qualifier: 'Multi-vehicle applications', all: every.map((p) => p.market) };
  return [shared, ...list.filter((p) => !isBearing(p))];
}

// ---------- filtering ----------
function matches(p, skip) {
  if (skip !== 'market' && state.market && p.market !== state.market) return false;
  if (skip !== 'industry' && state.industry.length && !state.industry.includes(p.industry)) return false;
  if (skip !== 'category' && state.category.length && !state.category.includes(p.category)) return false;
  if (state.q) {
    const hay = [p.name, p.label, p.qualifier, p.tagline, p.uses, market(p.market).label,
      industry(p.industry).label, category(p.category).label].join(' ').toLowerCase();
    if (!state.q.toLowerCase().split(/\s+/).every((word) => hay.includes(word))) return false;
  }
  return true;
}
const count = (skip, key, value) => {
  const list = data.products.filter((p) => p[key] === value && matches(p, skip));
  return (key === 'market' || state.market ? list : combine(list)).length;
};

// ---------- markets section ----------
function drawMarkets() {
  $('market-grid').innerHTML = data.markets.map((m, n) => {
    const items = data.products.filter((p) => p.market === m.id);
    const inds = [...new Set(items.map((p) => p.industry))].map((id) => industry(id).label);
    const cover = byId[m.cover] || items[0];
    return `<a class="p-mcard reveal" data-market="${m.id}" href="/products?market=${m.id}#range" style="--n:${n}">
      <span class="p-mcard-pic"><img src="${cover.image}" alt="" width="600" height="480" loading="lazy" /></span>
      <span class="p-mcard-region"><b>${m.code}</b>${afterCode(m, m.region)}</span>
      <strong class="p-mcard-title">${esc(m.long)}</strong>
      <span class="p-mcard-count"><b>${items.length}</b> product segments</span>
      <span class="p-mcard-sum">${esc(m.summary)}</span>
      <span class="p-mcard-inds">${inds.map((i) => `<i>${esc(i)}</i>`).join('')}</span>
      <span class="p-mcard-go">View ${esc(m.label)} <span aria-hidden="true">&rarr;</span></span>
    </a>`;
  }).join('');
  // the cards were added after main.js looked for "reveal" elements: show them as they scroll in
  const cards = [...document.querySelectorAll('.p-mcard')];
  if ('IntersectionObserver' in window && !calm) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
    }), { threshold: 0.15 });
    cards.forEach((c) => io.observe(c));
  } else cards.forEach((c) => c.classList.add('is-visible'));
  cards.forEach((card) => card.addEventListener('click', (e) => {
    e.preventDefault();
    set({ market: card.dataset.market, industry: [], category: [] });
    $('range').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  }));
}

// ---------- market tabs and filters ----------
function drawTabs() {
  const all = combine(data.products.filter((p) => matches(p, 'market'))).length;
  $('market-tabs').innerHTML = `<button type="button" data-market="" aria-pressed="${!state.market}">All markets <b>${all}</b></button>`
    + data.markets.map((m) => {
      const n = count('market', 'market', m.id);
      return `<button type="button" data-market="${m.id}" aria-pressed="${state.market === m.id}" ${n ? '' : 'data-empty'}>
        <i class="p-dot" aria-hidden="true"></i>${esc(m.label)} <b>${n}</b></button>`;
    }).join('');
  // on narrow screens the tabs scroll sideways: keep the chosen market in view
  const tabs = $('market-tabs');
  const on = tabs.querySelector('[aria-pressed="true"]');
  if (tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = on.offsetLeft - tabs.offsetLeft - 16;
}

function drawFacet(el, key, list) {
  const found = data.products.filter((p) => matches(p, key));
  const total = (state.market ? found : combine(found)).length;
  el.innerHTML = `<button type="button" data-value="" aria-pressed="${!state[key].length}"><span>All</span><b>${total}</b></button>`
    + list.map((item) => {
      const n = count(key, key, item.id);
      const on = state[key].includes(item.id);
      return `<button type="button" data-value="${item.id}" aria-pressed="${on}" ${n || on ? '' : 'disabled'}>
        <span>${esc(item.label)}</span><b>${n}</b></button>`;
    }).join('');
}

function drawChips() {
  const chips = [];
  if (state.market) chips.push(['market', `Market: ${market(state.market).label}`]);
  state.industry.forEach((id) => chips.push([`industry:${id}`, `Industry: ${industry(id).label}`]));
  state.category.forEach((id) => chips.push([`category:${id}`, `Type: ${category(id).label}`]));
  if (state.q) chips.push(['q', `Search: “${state.q}”`]);
  $('active-chips').innerHTML = chips.map(([key, text]) =>
    `<button type="button" data-clear="${key}">${esc(text)} <span aria-label="Remove">&times;</span></button>`).join('');
  const extra = state.industry.length + state.category.length + (state.q ? 1 : 0);
  $('filter-count').textContent = extra;
  $('filter-count').hidden = !extra;
}

// ---------- the cards, in groups ----------
function card(p, n) {
  const m = market(p.market);
  return `<article class="p-card${p.all ? ' is-all' : ''}" id="${p.id}" ${p.all ? '' : `data-market="${m.id}"`}>
    <figure class="p-card-img"><img src="${p.image}" width="900" height="900" alt="${esc(p.label)}, ${p.all ? 'all regions' : esc(m.long)}" loading="lazy" />${p.all ? mtags(p) : mtag(m)}<span class="p-shine" aria-hidden="true"></span><span class="p-view" aria-hidden="true">View details <i>&rarr;</i></span></figure>
    <div class="p-card-body">
      <p class="p-for">${esc(forLine(p))}</p>
      ${m.countries ? `<p class="p-countries">${m.countries.map((c) => `<span>${esc(c)}</span>`).join('')}</p>` : ''}
      <h3><button class="p-card-open" type="button" data-id="${p.id}">${esc(p.name)}</button></h3>
      <p class="p-card-text">${esc(p.tagline || p.uses)}</p>
      <div class="p-card-foot">
        <span class="p-cat">${esc(category(p.category).label)}</span>
        <a href="${enquiryHref(p)}">Enquire</a>
      </div>
    </div>
  </article>`;
}

function groupHead(kind, id, n) {
  if (kind === 'market') {
    const m = market(id);
    return `<header class="p-grp-head p-grp-market" data-market="${m.id}">
      <span class="p-grp-code" aria-hidden="true">${m.code}</span>
      <div><h3>${esc(m.long)} <b>${n}</b></h3><p>${esc(m.summary)}</p></div></header>`;
  }
  const item = kind === 'industry' ? industry(id) : category(id);
  return `<header class="p-grp-head"><div><h3>${esc(item.label)} <b>${n}</b></h3>${item.summary ? `<p>${esc(item.summary)}</p>` : ''}</div></header>`;
}

function drawGroups() {
  // with one market chosen, grouping by market would give a single group: use product type instead
  const kind = state.group === 'market' && state.market ? 'category' : state.group;
  document.querySelectorAll('.p-group button').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.group === kind);
    b.disabled = b.dataset.group === 'market' && !!state.market;
  });

  // show oil seals first, then o-rings, then gaskets; the other types follow in their original order
  // European region: oil seals, then valve stem seals, then gaskets
  const TYPE_ORDER = state.market === 'european'
    ? ['oil-seals', 'valve-stem-seals', 'gaskets']
    : ['oil-seals', 'o-rings-hydraulics', 'gaskets'];
  const rank = (p) => { const i = TYPE_ORDER.indexOf(p.category); return i === -1 ? TYPE_ORDER.length : i; };
  let list = data.products.filter((p) => matches(p)).sort((a, b) => rank(a) - rank(b));
  if (!state.market) list = combine(list);
  const order = { market: data.markets, industry: data.industries, category: data.categories }[kind];
  visibleList = [];
  let n = 0;
  // bearing seals always come last, in a group of their own
  const own = list.filter(isBearing);
  let html = order.map((g) => {
    const items = list.filter((p) => p[kind] === g.id && !own.includes(p));
    if (!items.length) return '';
    visibleList.push(...items);
    return `<section class="p-grp" ${kind === 'market' ? `data-market="${g.id}"` : ''}>${groupHead(kind, g.id, items.length)}
      <div class="p-grid">${items.map((p) => card(p, n++)).join('')}</div></section>`;
  }).join('');
  if (own.length) {
    visibleList.push(...own);
    html += `<section class="p-grp">${groupHead('category', 'bearing-seals', own.length)}
      <div class="p-grid">${own.map((p) => card(p, n++)).join('')}</div></section>`;
  }

  $('groups').innerHTML = html || `<div class="p-empty"><p>No products match these filters.</p>
    <button type="button" class="btn btn-line" data-clear="all">Clear all filters</button></div>`;
  // cards rise into place, one after another, as they scroll into view
  cardIO?.disconnect();
  const cards = [...$('groups').querySelectorAll('.p-card')];
  if (calm || !('IntersectionObserver' in window)) cards.forEach((c) => c.classList.add('is-in'));
  else {
    cardIO = new IntersectionObserver((entries) => {
      entries.filter((e) => e.isIntersecting).forEach((e, i) => {
        e.target.style.setProperty('--d', Math.min(i, 5));
        e.target.classList.add('is-in');
        cardIO.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    cards.forEach((c) => cardIO.observe(c));
  }

  const where = state.market ? `products in ${market(state.market).long}` : 'products across all markets';
  $('result-count').innerHTML = `Showing <b>${list.length}</b> ${list.length === 1 ? where.replace('products', 'product') : where}`;
}

// ---------- state ----------
function draw() {
  drawTabs();
  drawFacet($('facet-industry'), 'industry', data.industries);
  drawFacet($('facet-category'), 'category', data.categories);
  drawChips();
  drawGroups();
}

function writeUrl() {
  const params = new URLSearchParams();
  if (state.market) params.set('market', state.market);
  if (state.industry.length) params.set('industry', state.industry.join(','));
  if (state.category.length) params.set('type', state.category.join(','));
  if (state.q) params.set('q', state.q);
  if (state.group !== 'market') params.set('group', state.group);
  const qs = params.toString();
  history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);
}

function set(changes) {
  Object.assign(state, changes);
  draw();
  writeUrl();
}

function readUrl() {
  const params = new URLSearchParams(location.search);
  const valid = (list, v) => (list.some((x) => x.id === v) ? v : '');
  const several = (list, v) => [...new Set((v || '').split(','))].filter((id) => valid(list, id));
  state.market = valid(data.markets, params.get('market'));
  state.industry = several(data.industries, params.get('industry'));
  state.category = several(data.categories, params.get('type'));
  state.q = (params.get('q') || '').slice(0, 60);
  state.group = ['market', 'industry', 'category'].includes(params.get('group')) ? params.get('group') : 'market';
  $('search').value = state.q;
}

// bring the top of the results back under the sticky bar after a filter change
function toResults() {
  const top = $('groups').getBoundingClientRect().top;
  const bar = document.querySelector('.p-bar').getBoundingClientRect().bottom;
  if (top < bar) window.scrollBy({ top: top - bar - 90, behavior: calm ? 'auto' : 'smooth' });
}

// ---------- one product in the dialog ----------
const dialog = $('product-dialog');

function open(p) {
  current = p;
  const m = market(p.market);
  $('dlg-img').src = p.image;
  $('dlg-img').alt = `${p.label}, ${p.all ? 'all regions' : m.long}`;
  $('dlg-mtag').outerHTML = p.all ? mtags(p, ' id="dlg-mtag"')
    : `<span class="p-mtag" id="dlg-mtag" data-market="${m.id}"><b>${m.code}</b>${afterCode(m, m.label)}</span>`;
  dialog.dataset.market = p.all ? '' : m.id;
  $('dlg-meta').innerHTML = `<span>${p.all ? 'All regions' : esc(m.long)}</span><span>${esc(industry(p.industry).label)}</span><span>${esc(category(p.category).label)}</span>`;
  $('dlg-title').textContent = p.name;
  $('dlg-for').textContent = forLine(p);
  $('dlg-tagline').textContent = p.tagline;
  $('dlg-tagline').hidden = !p.tagline;
  $('dlg-body').innerHTML = [['Uses', p.uses], ['Significance', p.significance], ['Why choose Silver Seals', p.why]]
    .map(([h, t]) => `<div class="p-sec"><h4>${h}</h4><p>${esc(t)}</p></div>`).join('');
  $('dlg-enquire').href = enquiryHref(p);
  $('dlg-enquire').textContent = p.all ? `Enquire about ${p.name}` : `Enquire about ${p.name}, ${m.label}`;

  const list = visibleList.includes(p) ? visibleList : [p];
  const i = list.indexOf(p);
  [['dlg-prev', list[i - 1]], ['dlg-next', list[i + 1]]].forEach(([id, other]) => {
    const btn = $(id);
    btn.hidden = !other;
    if (other) btn.querySelector('span:not([aria-hidden])').textContent = `${other.name} · ${other.all ? 'All' : market(other.market).code}`;
  });

  if (!dialog.open) dialog.showModal();
  dialog.querySelector('.p-dlg-box').scrollTop = 0;
  history.replaceState(null, '', `${location.pathname}${location.search}#${p.id}`);
}

function step(by) {
  const next = visibleList[visibleList.indexOf(current) + by];
  if (next) open(next);
}

// ---------- events ----------
function wire() {
  $('market-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    set({ market: b.dataset.market });
    toResults();
  });
  [['facet-industry', 'industry'], ['facet-category', 'category']].forEach(([id, key]) => {
    $(id).addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      // "All" clears the choice; any other option is switched on or off
      const v = b.dataset.value;
      set({ [key]: !v ? [] : state[key].includes(v) ? state[key].filter((x) => x !== v) : [...state[key], v] });
      if (!matchMedia('(max-width: 900px)').matches) toResults();
    });
  });
  document.querySelector('.p-group').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && !b.disabled) set({ group: b.dataset.group });
  });
  let typing;
  $('search').addEventListener('input', (e) => {
    clearTimeout(typing);
    typing = setTimeout(() => set({ q: e.target.value.trim().slice(0, 60) }), 160);
  });
  const clear = (key) => {
    if (key === 'all') { set({ market: '', industry: [], category: [], q: '' }); $('search').value = ''; return; }
    const [k, id] = key.split(':'); // "industry:hcv" removes one choice; "industry" removes them all
    if (id) return set({ [k]: state[k].filter((x) => x !== id) });
    set({ [key]: Array.isArray(state[key]) ? [] : '' });
    if (key === 'q') $('search').value = '';
  };
  $('active-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-clear]'); if (b) clear(b.dataset.clear); });
  $('groups').addEventListener('click', (e) => {
    const b = e.target.closest('[data-clear]');
    if (b) return clear(b.dataset.clear);
    const c = e.target.closest('.p-card');
    if (c && !e.target.closest('a')) open(visibleList.find((p) => p.id === c.id) || byId[c.id]);
  });
  $('reset').addEventListener('click', () => { clear('industry'); clear('category'); clear('q'); });

  // a suggestion picked in the header while already on this page
  window.addEventListener('hashchange', () => {
    const p = byId[location.hash.slice(1)];
    if (p) open(p);
  });

  // filters drawer (small screens)
  const side = $('filters');
  const drawer = (on) => {
    side.classList.toggle('is-open', on);
    document.documentElement.classList.toggle('p-drawer-open', on);
    $('filter-open').setAttribute('aria-expanded', on);
    if (on) side.querySelector('button, input').focus();
  };
  // on a wide screen the Filters button slides the panel in and out; on a phone it opens the sheet
  const shop = document.querySelector('.p-shop');
  const wide = matchMedia('(min-width: 901px)');
  $('filter-open').addEventListener('click', () => {
    if (!wide.matches) return drawer(true);
    const closed = shop.classList.toggle('side-closed');
    $('filter-open').setAttribute('aria-expanded', !closed);
    if (!closed) $('search').focus({ preventScroll: true });
  });
  $('filter-close').addEventListener('click', () => drawer(false));
  $('filter-done').addEventListener('click', () => { drawer(false); toResults(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && side.classList.contains('is-open')) drawer(false); });
  side.addEventListener('click', (e) => { if (e.target === side) drawer(false); });

  // dialog
  $('dlg-prev').addEventListener('click', () => step(-1));
  $('dlg-next').addEventListener('click', () => step(1));
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog || e.target.closest('.p-dlg-close')) dialog.close();
  });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') step(-1);
    if (e.key === 'ArrowRight') step(1);
  });
  dialog.addEventListener('close', () => {
    history.replaceState(null, '', location.pathname + location.search);
    document.getElementById(current?.id)?.querySelector('.p-card-open').focus({ preventScroll: true });
  });
}

// ---------- polish: spotlight that follows the mouse, count-up numbers, market links in the hero ----------
function polish() {
  // cards glow in their market colour around the pointer
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.p-card, .p-mcard');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', `${e.clientX - r.left}px`);
    c.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });

  // the hero's market links filter this page instead of reloading it
  document.querySelectorAll('.p-hero-chips a').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    set({ market: a.dataset.market, industry: [], category: [] });
    $('range').scrollIntoView({ behavior: calm ? 'auto' : 'smooth' });
  }));

  // the facts strip counts up when it comes into view
  const nums = [...document.querySelectorAll('[data-count]')];
  if (calm || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => entries.forEach((en) => {
    if (!en.isIntersecting) return;
    io.unobserve(en.target);
    const to = +en.target.dataset.count, from = +(en.target.dataset.from || 0), t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 1400);
      en.target.textContent = Math.round(from + (to - from) * (1 - (1 - k) ** 3));
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }), { threshold: 0.6 });
  nums.forEach((n) => io.observe(n));
}

// ---------- start ----------
fetch('/data/catalogue.json?v=38')
  .then((res) => res.json())
  .then((json) => {
    data = json;
    byId = Object.fromEntries(data.products.map((p) => [p.id, p]));
    readUrl();
    drawMarkets();
    draw();
    wire();
    polish();
    // a link to one product (e.g. /products#hub-seals) opens it
    const linked = byId[location.hash.slice(1)];
    if (linked) {
      document.getElementById(linked.id)?.scrollIntoView({ block: 'center' });
      open(linked);
    } else if (/^#[a-z-]+$/.test(location.hash)) {
      // the browser jumped to #range before the cards were drawn: jump again now the page is full height
      document.querySelector(location.hash)?.scrollIntoView();
    }
  })
  .catch(() => {
    $('groups').innerHTML = '<p class="p-empty">The product range could not be loaded. Please refresh the page, or <a href="/enquiry">send us an enquiry</a>.</p>';
  });
