/**
 * Build-time prerender: bake the register rows, facet chips, count line and
 * the normalised grant data into index.html, so the browser's first paint
 * needs no fetch, no parsing and no client-side render. Idempotent.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { loadGrants, deadlineState } from '../src/lib/loadGrants.js';
import { entryHtml, esc } from '../src/lib/render.js';

const htmlPath = new URL('../index.html', import.meta.url);
let html = readFileSync(htmlPath, 'utf8');

const grants = await loadGrants();

// 1. rows
const rows = grants.map((g, i) => entryHtml(g, i, new Set(), false)).join('')
  .replace(/>\s+</g, '><');  // minify: parser skips whitespace text nodes anyway
const listRe = /(<ul id="list" class="list">)[\s\S]*?(<\/ul>)/;
if (!listRe.test(html)) throw new Error('list container not found in index.html');
html = html.replace(listRe, (_m, open, close) => `${open}${rows}\n  ${close}`);

// 2. facet chips
const counts = new Map();
for (const g of grants) counts.set(g.providerType, (counts.get(g.providerType) ?? 0) + 1);
const chips = [...counts.entries()]
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([type, n]) =>
    `<button type="button" class="facet-chip" aria-pressed="false" data-type="${esc(type)}">${esc(type)}<sup>${n}</sup></button>`)
  .join('');
const chipsRe = /(<div class="facet-group" role="group" aria-label="Filter by provider type" id="type-filter">)[\s\S]*?(<\/div>)/;
if (!chipsRe.test(html)) throw new Error('type-filter container not found in index.html');
html = html.replace(chipsRe, (_m, open, close) => `${open}${chips}${close}`);

// 3. count line
const st = (s) => grants.filter((g) => deadlineState(g).status === s).length;
const count =
  `Showing ${grants.length} of ${grants.length} entries` +
  ` · ${st('closing-soon')} closing within 30 days` +
  ` · ${st('rolling')} rolling · ${st('varies')} varies by intake`;
html = html.replace(/(<p id="count" class="count" aria-live="polite">)[^<]*(<\/p>)/, `$1${esc(count)}$2`);

// 4. embedded data (parsed lazily by main.js on first interaction)
const data = JSON.stringify(grants).replace(/</g, '\\u003c');
const dataTag = `<script type="application/json" id="grants-data">${data}</script>`;
if (html.includes('id="grants-data"')) {
  html = html.replace(/<script type="application\/json" id="grants-data">[\s\S]*?<\/script>/, dataTag);
} else {
  html = html.replace('<script type="module"', `${dataTag}\n    <script type="module"`);
}

writeFileSync(htmlPath, html);
console.log(`prebuild: baked ${grants.length} rows, ${counts.size} chips, count line`);
