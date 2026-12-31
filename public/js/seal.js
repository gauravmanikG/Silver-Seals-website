// /seal?q=...  Lists every seal that matches an OEM number, a size or an application (open to everyone).
// A full OEM number never gets here: the server sends it to that number's own page.
const $ = (id) => document.getElementById(id);
const make = (tag, text = '', className = '') => Object.assign(document.createElement(tag), { textContent: text, className });
const link = (text, href, className = '') => Object.assign(make('a', text, className), { href });
const say = (text, isError = false) => {
  $('portal-status').textContent = text;
  $('portal-status').className = `form-status${isError ? ' error' : ''}`;
};
const DISCLAIMER = 'The images, OEM numbers and application are provided for reference purposes only. All rights belong to their respective owners.';
const params = new URLSearchParams(location.search);
const asked = (params.get('q') || params.get('oem') || '').trim().slice(0, 100);
const filters = Object.assign(make('div', '', 'seal-filters'), { role: 'group', ariaLabel: 'Show only one type of product' });
const grid = make('div', '', 'seal-grid');
const moreButton = Object.assign(make('button', 'Show more products', 'btn seal-load'), { type: 'button' });
let page = 0;
let type = params.get('type') || ''; // '' = all products
let turn = 0; // answers that arrive after another filter was chosen are ignored

function card({ name, number, href, size, application, position, image }) {
  const box = link('', href || `/enquiry?oem=${encodeURIComponent(number)}`, 'seal-item');
  const picture = make('span', image ? '' : 'No picture', 'seal-item-pic');
  if (image) picture.append(Object.assign(make('img'), { src: image, alt: `${name}, OEM number ${number}`, loading: 'lazy', width: 150, height: 150 }));
  const text = make('span', '', 'seal-item-text');
  text.append(make('small', name), make('strong', number));
  [['Size', size], ['Application', application], ['Position', position]].forEach(([label, value]) => {
    if (!value) return;
    const line = make('span', '', 'seal-item-line');
    line.append(make('b', `${label}: `), value);
    text.append(line);
  });
  text.append(make('span', href ? 'View details →' : 'Enquire →', 'seal-item-go'));
  box.append(picture, text);
  return box;
}

function notFound() {
  const box = make('div', '', 'seal-none');
  const text = make('p', 'Check the number, size (for example 70x90x10) or vehicle make and try again, or ');
  text.append(link('send us an enquiry', `/enquiry?oem=${encodeURIComponent(asked)}`), ' and our team will look for it. You can also ', link('browse our products', '/products'), '.');
  box.append(make('h2', `No seal found for “${asked}”`), text);
  return box;
}

// "All products 618 | Oil Seals 590 | Gaskets 12": made once, the counts stay the same whichever is chosen
function showFilters({ all, types }) {
  if (all < 2) return;
  if (!filters.children.length) {
    filters.append(...[{ id: '', label: 'All Products', count: all }, ...types].map(({ id, label, count }) => {
      const button = Object.assign(make('button', label), { type: 'button' });
      button.dataset.type = id;
      button.append(' ', make('span', count.toLocaleString('en-IN')));
      button.addEventListener('click', () => choose(id));
      return button;
    }));
    $('results').before(filters);
  }
  for (const button of filters.children) button.setAttribute('aria-pressed', button.dataset.type === type);
}

function choose(id) {
  if (id === type) return;
  type = id;
  page = 0;
  // the address keeps the filter, so going back from a product (or sharing the link) shows the same list
  const url = new URL(location.href);
  if (id) url.searchParams.set('type', id); else url.searchParams.delete('type');
  history.replaceState(null, '', url);
  load();
}

async function load() {
  const mine = ++turn;
  moreButton.disabled = true;
  if (!page) say('Searching...');
  const res = await fetch(`/api/seals?q=${encodeURIComponent(asked)}&page=${page + 1}&type=${encodeURIComponent(type)}`).catch(() => null);
  const reply = await res?.json().catch(() => null);
  if (mine !== turn) return;
  moreButton.disabled = false;
  if (!reply?.ok) return say(reply?.error || 'Could not reach the server. Please try again.', true);
  if (!reply.total) { say(''); $('results').replaceChildren(notFound()); return; }
  page += 1;
  type = reply.type;
  showFilters(reply);
  if (page === 1) grid.replaceChildren();
  const cards = reply.results.map(card);
  grid.append(...cards);
  if (page === 1) $('results').replaceChildren(grid, moreButton, make('p', DISCLAIMER, 'seal-note'));
  else cards[0]?.focus({ preventScroll: true }); // keyboard users carry on from the first new seal
  moreButton.hidden = !reply.more;
  say(`${reply.total.toLocaleString('en-IN')} ${reply.total === 1 ? 'product' : 'products'} found for “${asked}”${type ? ` in ${reply.types.find((t) => t.id === type).label}` : ''}${reply.more ? `, showing ${grid.children.length}` : ''}`);
}

$('oem').value = asked;
moreButton.addEventListener('click', load);
if (asked) load();
