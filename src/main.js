import './style.css';
import {
  loadGrants,
  deadlineState,
  formatAmount,
} from './lib/loadGrants.js';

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
};

const state = {
  grants: [],
  query: '',
  types: new Set(),
  status: 'all',
  sort: 'deadline',
  expanded: new Set(),
};

/* ---------- rendering ---------- */

function providerTypes(grants) {
  const counts = new Map();
  for (const g of grants) counts.set(g.providerType, (counts.get(g.providerType) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

function renderTypeChips() {
  const entries = providerTypes(state.grants);
  els.typeFilter.innerHTML = '';
  for (const [type, n] of entries) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'facet-chip';
    chip.setAttribute('aria-pressed', String(state.types.has(type)));
    chip.append(type, Object.assign(document.createElement('sup'), { textContent: String(n) }));
    chip.addEventListener('click', () => {
      state.types.has(type) ? state.types.delete(type) : state.types.add(type);
      chip.setAttribute('aria-pressed', String(state.types.has(type)));
      render();
    });
    els.typeFilter.append(chip);
  }
}

function whenLabel(grant) {
  const s = deadlineState(grant);
  if (s.status === 'rolling') return 'Rolling intake';
  if (s.status === 'varies') return 'Varies by intake';
  if (!grant.deadline) return '—';
  const date = new Date(grant.deadline + 'T23:59:59')
    .toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  if (s.status === 'closed') return `Closed · was ${date}`;
  const days = s.daysLeft === 1 ? '1 day left' : `${s.daysLeft} days left`;
  return `${date} · ${days}`;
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

function renderList(grants) {
  els.list.innerHTML = '';
  const frag = document.createDocumentFragment();

  grants.forEach((g, i) => {
    const li = document.createElement('li');
    li.className = 'entry';

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'entry-head entry-chevron';
    head.setAttribute('aria-expanded', String(state.expanded.has(g.id)));

    const no = document.createElement('span');
    no.className = 'entry-no';
    no.textContent = String(i + 1).padStart(2, '0');

    const title = document.createElement('span');
    title.className = 'entry-title';
    const name = document.createElement('h3');
    name.className = 'entry-name';
    name.textContent = g.name;
    const provider = document.createElement('span');
    provider.className = 'entry-provider';
    provider.textContent = g.provider;
    title.append(name, provider);

    const amount = document.createElement('span');
    amount.className = 'entry-amount';
    amount.textContent = formatAmount(g);

    const when = document.createElement('span');
    const st = deadlineState(g).status;
    when.className = 'entry-when' + (st === 'closing-soon' ? ' closing-soon' : st === 'closed' ? ' closed' : '');
    when.textContent = whenLabel(g);

    head.append(no, title, amount, when);

    const detail = document.createElement('div');
    detail.className = 'entry-detail';
    detail.hidden = !state.expanded.has(g.id);
    detail.id = `detail-${g.id}`;
    head.setAttribute('aria-controls', detail.id);

    const dl = document.createElement('dl');
    const row = (label, text) => {
      const dt = document.createElement('dt');
      const dd = document.createElement('dd');
      dt.textContent = label;
      dd.textContent = text;
      dl.append(dt, dd);
    };
    row('Eligibility', g.eligibility);
    row('Funding type', g.fundingType === 'Grant' ? 'Grant' : `${g.fundingType} (not an outright grant)`);
    row('Provider type', g.providerType);
    if (g.category) row('Category', g.category);
    const amountLine = formatAmount(g) === g.amountNote ? g.amountNote : `${formatAmount(g)} — ${g.amountNote}`;
    row('Amount', amountLine);

    const note = document.createElement('p');
    note.className = 'entry-note';
    note.textContent = g.notes;

    const link = document.createElement('a');
    link.className = 'apply-link';
    link.href = g.applyUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'Apply on provider site ↗';

    detail.append(dl, note, link);
    head.addEventListener('click', () => {
      state.expanded.has(g.id) ? state.expanded.delete(g.id) : state.expanded.add(g.id);
      const open = state.expanded.has(g.id);
      head.setAttribute('aria-expanded', String(open));
      detail.hidden = !open;
    });

    li.append(head, detail);
    frag.append(li);
  });

  els.list.append(frag);
}

function render() {
  const grants = visibleGrants();
  renderList(grants);

  const st = (s) => state.grants.filter((g) => deadlineState(g).status === s).length;
  els.count.textContent =
    `Showing ${grants.length} of ${state.grants.length} entries` +
    ` · ${st('closing-soon')} closing within 30 days` +
    ` · ${st('rolling')} rolling · ${st('varies')} varies by intake`;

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
  els.search.addEventListener('input', () => { state.query = els.search.value; render(); });
  els.status.addEventListener('change', () => { state.status = els.status.value; render(); });
  els.sort.addEventListener('change', () => { state.sort = els.sort.value; render(); });
  els.clearFilters.addEventListener('click', () => {
    state.query = '';
    state.types.clear();
    state.status = 'all';
    els.search.value = '';
    els.status.value = 'all';
    els.typeFilter.querySelectorAll('.facet-chip')
      .forEach((c) => c.setAttribute('aria-pressed', 'false'));
    render();
  });
}

loadGrants()
  .then((grants) => {
    state.grants = grants;
    renderTypeChips();
    wireControls();
    render();
  })
  .catch(showError);
