/**
 * Data-load layer.
 *
 * The site renders whatever grants are in `src/data/grants.csv`.
 * To swap in a new CSV: replace that file and re-run. Unknown extra
 * columns are ignored; missing optional columns degrade gracefully.
 *
 * Canonical columns:
 *   id, name, provider, provider_type, category, eligibility,
 *   amount_min, amount_max, amount_note, deadline (YYYY-MM-DD,
 *   'rolling', or 'varies…'), apply_url, notes
 *
 * The scraper's schema (grant_name, provider, eligibility, amount,
 * deadline, apply_url, source_url, last_checked) is accepted as-is —
 * grant_name/amount are aliased to name/amount_note, source_url and
 * last_checked are surfaced in each entry's notes, and provider_type
 * is derived from the provider name when the column is absent.
 */

export const REQUIRED_FIELDS = ['name', 'provider', 'amount_note', 'apply_url'];

/** Scraper-schema aliases → canonical keys. */
const ALIASES = { grant_name: 'name', amount: 'amount_note' };

/** Best-effort provider_type from the provider name (scraper CSV has none). */
export function deriveProviderType(provider = '') {
  const p = provider.toLowerCase();
  if (/\b(undp|united nations)\b/.test(p)) return 'International';
  if (/\b(bank|tekun|punb|bsn|bnm|microfinanc|financing)\b/.test(p)) return 'Bank / financing';
  if (/\b(yayasan|foundation)\b/.test(p)) return 'Foundation';
  if (/\b(ministry|kementerian|government|commission|corporation|council|authority|agency|dept|department)\b/.test(p)
    || /\b(mara|sme corp|cradle|mdec|mida|matrade|mtdc|sidec|invest selangor|mgtc|skm|kpkm|khazanah)\b/.test(p)) return 'Government / agency';
  return 'Corporate / programme';
}

/** RFC-4180-style CSV parser (handles quoted fields, escaped quotes, CRLF). */
export function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  if (rows.length === 0) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  return rows.slice(1)
    .filter((r) => r.some((cell) => cell.trim() !== ''))
    .map((r) => {
      const rec = {};
      header.forEach((h, i) => { rec[h] = (r[i] ?? '').trim(); });
      return rec;
    });
}

const isoOrNull = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null);
const intOrNull = (s) => (s === '' || s == null ? null : Math.round(Number(String(s).replace(/[^\d.]/g, ''))));

/** Normalise a raw CSV record into the shape the UI expects. */
export function normalise(rawIn) {
  const raw = { ...rawIn };
  for (const [from, to] of Object.entries(ALIASES)) {
    if (raw[from] && !raw[to]) raw[to] = raw[from];
    delete raw[from];
  }
  const deadlineRaw = (raw.deadline || '').trim();
  // 'varies' in the deadline column, or an "Intake: varies (…)" note when
  // the column is empty — both mean the programme has no single fixed window.
  const varies = /^varies/i.test(deadlineRaw)
    || (!deadlineRaw && /^intake:\s*varies/i.test(raw.notes || ''));
  const notes = (raw.notes || '')
    .replace(/\s*[—–-]\s*Source:.*$/s, '')            // strip provenance suffix
    .replace(/\s*·\s*Data checked.*$/is, '')          // strip check date
    .replace(/\s*\(no fixed closing date in the official source[^)]*\)/gi, '')
    .replace(/\s*\(cohort-based\)\s*\./gi, '.').trim()
    .replace(/\.\s*\.$/, '.');
  return {
    id: raw.id || (raw.name || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: raw.name || 'Untitled grant',
    provider: raw.provider || '—',
    providerType: raw.provider_type || raw.providerType || deriveProviderType(raw.provider),
    category: raw.category || '',
    eligibility: raw.eligibility || 'Eligibility criteria not published yet.',
    amountMin: intOrNull(raw.amount_min),
    amountMax: intOrNull(raw.amount_max),
    amountNote: raw.amount_note || 'Amount on application.',
    deadline: isoOrNull(deadlineRaw),
    deadlineNote: varies ? (deadlineRaw || 'varies') : '',
    fundingType: raw.funding_type || 'Grant',
    applyUrl: raw.apply_url || raw.apply_url_note || '#',
    notes
  };
}

export async function loadGrants(url = new URL('../data/grants.csv', import.meta.url)) {
  // Browsers fetch; Node (build scripts) reads from disk.
  const res = url.protocol === 'file:'
    ? { ok: true, status: 200, text: async () => (await import('node:fs')).readFileSync(url, 'utf8') }
    : await fetch(url);
  if (!res.ok) throw new Error(`Could not read grants data (${res.status})`);
  return parseCSV(await res.text()).map(normalise);
}

/* ---- derived helpers shared by the UI ---- */

export const DAY_MS = 86_400_000;

/** 'rolling' | {daysLeft, when} where when ∈ {open, closing-soon, closed} */
export function deadlineState(grant, now = new Date()) {
  if (!grant.deadline) {
    if (grant.deadlineNote) return { status: 'varies' };
    return { status: 'rolling' };
  }
  const d = new Date(grant.deadline + 'T23:59:59');
  const daysLeft = Math.ceil((d - now) / DAY_MS);
  if (daysLeft < 0) return { status: 'closed', daysLeft };
  if (daysLeft <= 30) return { status: 'closing-soon', daysLeft };
  return { status: 'open', daysLeft };
}

export function formatAmount(g) {
  const rm = (n) => 'RM ' + n.toLocaleString('en-MY');
  if (g.amountMin && g.amountMax && g.amountMin !== g.amountMax) return `${rm(g.amountMin)} – ${rm(g.amountMax)}`;
  if (g.amountMax) return `up to ${rm(g.amountMax)}`;
  if (g.amountMin) return `from ${rm(g.amountMin)}`;
  return g.amountNote;
}
