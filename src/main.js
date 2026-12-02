import './style.css';
import {
  loadGrants,
  deadlineState,
} from './lib/loadGrants.js';
import { entryHtml, detailHtml } from './lib/render.js';

const els = {
  search: document.getElementById('search'),
  typeFilter: document.getElementById('type-filter'),
  status: document.getElementById('status'),
  sort: document.getElementById('sort'),
  count: document.getElementById('count'),
  list: document.getElementById('list'),
  empty: document.getElementById('empty'),
  emptyReason: document.getElementById('empty-reason'),
  clearFilters: document.getElementById('clear-filters'),
  clearTop: document.getElementById('clear-filters-top'),
};

const state = {
  grants: [],
  query: '',
  types: new Set(),
  status: 'all',
  sort: 'deadline',
  expanded: new Set(),
};

/* Expanded/collapsed rows are wired once by delegation — the list is
   re-rendered as HTML on every filter change, so per-node listeners
   would be lost anyway. */
els.list.addEventListener('click', (e) => {
  const head = e.target.closest('.entry-head');
  if (!head || !els.list.contains(head)) return;
  const id = (head.getAttribute('aria-controls') || '').replace(/^detail-/, '');
  const open = head.getAttribute('aria-expanded') !== 'true';
  head.setAttribute('aria-expanded', String(open));
  const detail = document.getElementById(head.getAttribute('aria-controls'));
  if (detail) {
    // Prerendered rows ship with empty detail panes; fill on first expand.
    if (open && detail.dataset.detail === 'lazy') {
      ensureData();
      const g = state.grants.find((x) => x.id === id);
      if (g) {
        detail.innerHTML = detailHtml(g);
        detail.dataset.detail = 'inline';
      }
    }
    detail.hidden = !open;
  }
  if (open) state.expanded.add(id); else state.expanded.delete(id);
});

/* Facet chips, likewise: the build prerenders them, so clicks are delegated. */
els.typeFilter.addEventListener('click', (e) => {
  const chip = e.target.closest('.facet-chip');
  if (!chip || !els.typeFilter.contains(chip)) return;
  ensureData();
  const type = chip.dataset.type;
  state.types.has(type) ? state.types.delete(type) : state.types.add(type);
  chip.setAttribute('aria-pressed', String(state.types.has(type)));
  render();
});

/* ---------- data ---------- */

/** The build bakes the rendered rows, the facet chips, the count line and
 *  the normalised data into index.html (see scripts/prebuild.mjs). The
 *  prerendered markup IS the first paint — at load, this script only wires
 *  listeners. The dataset is parsed lazily, on first interaction. Dev mode
 *  (no prerender) falls back to fetching src/data/grants.csv. */
let dataLoaded = false;
function ensureData() {
  if (dataLoaded) return;
  dataLoaded = true;
  const tag = document.getElementById('grants-data');
  if (tag) {
    try {
      state.grants = JSON.parse(tag.textContent);
      return;
    } catch { /* fall through to fetch */ }
  }
  loadGrants()
    .then((grants) => { state.grants = grants; })
    .catch((err) => showError(err));
}

/* ---------- rendering ---------- */

function providerTypes(grants) {
  const counts = new Map();
  for (const g of grants) counts.set(g.providerType, (counts.get(g.providerType) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Only used in dev, when the chips were not prerendered. */
function renderTypeChips() {
  const entries = providerTypes(state.grants);
  els.typeFilter.innerHTML = '';
  for (const [type, n] of entries) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'facet-chip';
    chip.dataset.type = type;
    chip.setAttribute('aria-pressed', String(state.types.has(type)));
    chip.append(type, Object.assign(document.createElement('sup'), { textContent: String(n) }));
    els.typeFilter.append(chip);
  }
}

function visibleGrants() {
  const q = state.query.trim().toLowerCase();
  let out = state.grants.filter((g) => {
    if (q && ![g.name, g.provider, g.category, g.eligibility].join(' ').toLowerCase().includes(q)) return false;
    if (state.types.size && !state.types.has(g.providerType)) return false;
    if (state.status !== 'all') {
      const st = deadlineState(g).status;
      const key = st === 'closing-soon' ? 'closing-soon'
        : st === 'rolling' ? 'rolling'
        : st === 'varies' ? 'varies'
        : st === 'closed' ? 'closed'
        : 'open';
      if (key !== state.status && !(state.status === 'open' && st === 'closing-soon')) return false;
    }
    return true;
  });
  const maxOf = (g) => g.amountMax ?? g.amountMin ?? 0;
  out = out.sort((a, b) => {
    if (state.sort === 'az') return a.name.localeCompare(b.name);
    if (state.sort === 'amount') return maxOf(b) - maxOf(a);
    const da = deadlineState(a), db = deadlineState(b);
    const rank = (s) =>
      s.status === 'rolling' || s.status === 'varies' ? Infinity
        : s.status === 'closed' ? Number.MAX_SAFE_INTEGER
        : s.daysLeft;
    return rank(da) - rank(db) || a.name.localeCompare(b.name);
  });
  return out;
}

let renderSeq = 0;

/** Re-render the rows in small batches, yielding between them, so heavy
 *  filter interaction never blocks the main thread for long. A render
 *  token cancels stale batches when the user keeps typing. */
async function renderList(grants) {
  const seq = ++renderSeq;
  els.list.innerHTML = '';
  const BATCH = 8;
  for (let i = 0; i < grants.length; i += BATCH) {
    if (i > 0) await new Promise((r) => setTimeout(r));
    if (seq !== renderSeq) return;
    let html = '';
    grants.slice(i, i + BATCH).forEach((g, k) => { html += entryHtml(g, i + k, state.expanded); });
    els.list.insertAdjacentHTML('beforeend', html);
  }
}

function render() {
  const grants = visibleGrants();
  renderList(grants);

  const st = (s) => state.grants.filter((g) => deadlineState(g).status === s).length;
  els.count.textContent =
    `Showing ${grants.length} of ${state.grants.length} entries` +
    ` · ${st('closing-soon')} closing within 30 days` +
    ` · ${st('rolling')} rolling · ${st('varies')} varies by intake`;

  const active = Boolean(state.query.trim()) || state.types.size > 0 || state.status !== 'all';
  els.clearTop.hidden = !active;
  const n = state.types.size + (state.query.trim() ? 1 : 0) + (state.status !== 'all' ? 1 : 0);
  els.clearTop.textContent = n > 1 ? `Clear ${n} filters` : 'Clear filters';

  const noMatch = state.grants.length > 0 && grants.length === 0;
  els.empty.hidden = !noMatch;
  els.clearFilters.hidden = !noMatch;
  if (noMatch) els.emptyReason.textContent =
    'No entry in the register matches that search, provider type or status. Loosen one of them — or clear everything and read the whole register.';
}

function showError(err) {
  els.list.innerHTML = '';
  els.count.textContent = '';
  els.empty.hidden = false;
  els.clearFilters.hidden = true;
  els.emptyReason.textContent =
    `The register could not be loaded (${err.message}). Check that src/data/grants.csv exists and try again.`;
}

function wireControls() {
  els.search.addEventListener('input', () => { ensureData(); state.query = els.search.value; render(); });
  els.status.addEventListener('change', () => { ensureData(); state.status = els.status.value; render(); });
  els.sort.addEventListener('change', () => { ensureData(); state.sort = els.sort.value; render(); });
  const clearAll = () => {
    state.query = '';
    state.types.clear();
    state.status = 'all';
    els.search.value = '';
    els.status.value = 'all';
    els.typeFilter.querySelectorAll('.facet-chip')
      .forEach((c) => c.setAttribute('aria-pressed', 'false'));
    render();
  };
  els.clearFilters.addEventListener('click', clearAll);
  els.clearTop.addEventListener('click', clearAll);
}

wireControls();

/* ?q= prefill — makes the SearchAction target in the JSON-LD block real. */
const q = new URLSearchParams(location.search).get('q');
if (q) {
  els.search.value = q;
  state.query = q;
  if (els.list.children.length) { ensureData(); render(); }
  // dev fallback below renders once its fetch resolves
}

/* Dev fallback: no prerendered rows → fetch and render client-side. */
if (!els.list.children.length) {
  loadGrants()
    .then((grants) => {
      state.grants = grants;
      dataLoaded = true;
      if (!els.typeFilter.children.length) renderTypeChips();
      render();
    })
    .catch(showError);
}
