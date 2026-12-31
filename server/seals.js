// The seals behind the website's search (/seal) and the page of each OEM number (oemPages.js).
import { readFileSync } from 'node:fs';
import { buildSearch } from '../shared/search.js';
import { preparePages } from '../shared/oemPage.js';
import { indexSeals } from '../shared/seals.js';

export let index = null;
export let search = null;
try {
  const seals = JSON.parse(readFileSync(new URL('./data/seals.json', import.meta.url), 'utf8'));
  index = indexSeals(seals);
  search = buildSearch(index, seals);
  preparePages(index);
} catch (err) {
  console.error('[seals] the seal search is off:', err.message);
}

