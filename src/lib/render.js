/**
 * Shared rendering helpers — used by the browser (src/main.js) for
 * re-rendering on filter changes and by scripts/prebuild.mjs to bake the
 * initial register into index.html at build time.
 */
import { deadlineState } from './loadGrants.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

export function whenLabel(grant) {
  const s = deadlineState(grant);
  if (s.status === 'rolling') return 'Rolling intake';
  if (s.status === 'varies') return 'Varies by intake';
  if (!grant.deadline) return '—';
  const date = new Date(grant.deadline + 'T23:59:59')
    .toLocaleDateString('en-MY', { day: 'numeric', month: 'short', year: 'numeric' });
  if (s.status === 'closed') return `Closed (was ${date})`;
  const days = s.daysLeft === 1 ? '1 day left' : `${s.daysLeft} days left`;
  return `${date}, ${days}`;
}

function amountHeadline(g) {
  const rm = (n) => 'RM ' + n.toLocaleString('en-MY');
  if (g.amountMin && g.amountMax && g.amountMin !== g.amountMax) return `${rm(g.amountMin)} – ${rm(g.amountMax)}`;
  if (g.amountMax) return `up to ${rm(g.amountMax)}`;
  if (g.amountMin) return `from ${rm(g.amountMin)}`;
  return g.amountNote;
}

function amountLine(g) {
  const headline = amountHeadline(g);
  return headline === g.amountNote ? g.amountNote : `${headline} — ${g.amountNote}`;
}

/** Detail-pane amount: the headline in bold, plus the note only when it adds
 *  information — strips a leading echo of the headline from the note. */
function amountDetail(g) {
  const headline = amountHeadline(g);
  const note = (g.amountNote || '').trim();
  if (!note || note === headline) return `<strong>${esc(headline)}</strong>`;
  const stripped = note.replace(/^up to\s*RM[\d,.]+\s*/i, '').trim();
  const extra = stripped && stripped !== note ? stripped : note;
  return `<strong>${esc(headline)}</strong><span class="amount-note">${esc(extra)}</span>`;
}

/** One register row as HTML. The row header is a div carrying two actions:
 *  the expand button (title block) and a quiet Apply link, so the primary
 *  action is reachable without expanding. The detail pane is rendered inline
 *  when `withDetail` is true (client re-renders), or left empty with
 *  data-detail="lazy" when false (build-time prerender — keeps first-paint
 *  HTML small; the pane is filled from the embedded dataset on first
 *  expand). All data is escaped. */
export function entryHtml(g, i, expanded, withDetail = true) {
  const st = deadlineState(g).status;
  const whenCls = st === 'closing-soon' ? ' closing-soon' : st === 'closed' ? ' closed' : st === 'varies' ? ' varies' : '';
  const open = expanded.has(g.id);
  const detail = withDetail || open ? detailHtml(g) : '';
  return `
  <li class="entry">
    <div class="entry-head">
      <span class="entry-no">${String(i + 1).padStart(2, '0')}</span>
      <button type="button" class="entry-expand" aria-expanded="${open}"
        aria-controls="detail-${esc(g.id)}">
        <span class="entry-title">
          <h2 class="entry-name">${esc(g.name)}</h2>
          <span class="entry-provider">${esc(g.provider)}</span>
        </span>
      </button>
      <a class="entry-apply" href="${esc(g.applyUrl)}" target="_blank" rel="noopener noreferrer"
        aria-label="Apply for ${esc(g.name)} on the provider site">Apply<span aria-hidden="true"> ↗</span></a>
      <span class="entry-amount">${esc(amountHeadline(g))}</span>
      <span class="entry-when${whenCls}">${esc(whenLabel(g))}</span>
    </div>
    <div class="entry-detail" id="detail-${esc(g.id)}" data-detail="${withDetail ? 'inline' : 'lazy'}" ${open ? '' : 'hidden'}>
      ${detail}
    </div>
  </li>`;
}

/** The expanded pane: eligibility, funding type, provider, category, amount,
 *  provenance notes and the apply link. */
export function detailHtml(g) {
  const funding = g.fundingType === 'Grant' ? 'Grant' : g.fundingType;
  return `
      <dl>
        <dt>Eligibility</dt><dd>${esc(g.eligibility)}</dd>
        <dt>Funding type</dt><dd><span class="funding-type">${funding}</span></dd>
        <dt>Provider type</dt><dd>${esc(g.providerType)}</dd>
        ${g.category ? `<dt>Category</dt><dd>${esc(g.category)}</dd>` : ''}
        <dt>Amount</dt><dd>${amountDetail(g)}</dd>
      </dl>
      ${g.notes ? `<p class="entry-note">${esc(g.notes)}</p>` : ''}
      <a class="apply-link" href="${esc(g.applyUrl)}" target="_blank" rel="noopener noreferrer"
        aria-label="Apply for ${esc(g.name)} on the provider site">Apply</a>`;
}
