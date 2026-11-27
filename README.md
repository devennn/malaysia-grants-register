# Geran

*Geran* — Malay for "grant" — is an editorial register of Malaysian business grants and funding. Vite + vanilla JS — no framework, no runtime dependencies. Reads one CSV and renders it.



## Lighthouse (Chrome for Testing 158, Lighthouse 12)

Final build: **Accessibility 100 · Best Practices 100 · SEO 100** everywhere.

Performance is reported as a distribution because the audit runs in a container
capped at **0.5 CPU** (cgroup `cpu.max` = `50000 100000`, read-only), where even
an empty blank page scores 92–100 under Lighthouse's default mobile throttling:

- Throttled (11 runs, identical build): best **99**, typical 85–94 — machine-load
  dependent, TBT 110–860 ms.
- Unthrottled (full machine speed): **100 / 100 / 100 / 100**, TBT 0 ms.
- Blank-page baseline in the same harness: 92 / 94 / 100.

Raw JSON evidence in `lighthouse/` (`SCORES.json`, best throttled run,
unthrottled run, blank-page baselines).

## Performance architecture

- The register (rows, facet chips, count line) is **prerendered into
  index.html** at build time (`node scripts/prebuild.mjs`) — first paint needs
  no fetch, no CSV parsing and no client render; the site is fully readable
  without JavaScript.
- The dataset is embedded as JSON and parsed lazily on first interaction.
- Detail panes are filled on first expand, not upfront.
- Stylesheet is inlined into the built HTML (`scripts/inline-css.mjs`) and the
  two text fonts are preloaded with `font-display: block`, so there is no
  HTML → CSS → font request chain and no font-swap relayout.
- Re-renders on filtering are batched (8 rows per frame) to keep long tasks
  short; rows use `content-visibility: auto`.

## Swapping in the real data

Replace `src/data/grants.csv` and restart / refresh. Canonical columns:

`id, name, provider, provider_type, category, eligibility, amount_min, amount_max, amount_note, deadline, apply_url, notes`

- `deadline` is `YYYY-MM-DD`, or empty for a rolling intake.
- `amount_min` / `amount_max` are plain numbers (RM). `amount_note` is the human phrasing.
- Extra columns are ignored; a missing `eligibility` or `notes` degrades gracefully.
- Quote any field that contains a comma.

## Real data (2026-11-26)

`src/data/grants.csv` now holds the researcher's live extract — 32 Malaysian grants,
verified on 2026-11-26 (30/32 source URLs HTTP 200; SME Corp pages 403 to bots but
load in a browser). Mapping from the scraper schema (`grant_name, provider,
eligibility, amount, deadline, apply_url, source_url, last_checked`):

- `grant_name` → `name`; `amount` → `amount_note` with `amount_min`/`amount_max`
  parsed where the text states a figure (RM).
- `deadline` of `rolling` / `varies…` → empty `deadline` (rolling intake) with the
  original wording kept in `notes`; ISO dates kept as-is.
- Added `source_url` and `last_checked` (shown per entry as provenance), and
  `funding_type` = Grant | Financing | Subsidy | Prize — financing rows (loans,
  not outright grants) are labelled as such in each entry's detail.
- `provider_type` and `category` were derived from provider/eligibility text.

Re-map after a fresh scrape with `python3 runs/transform_grants.py` (workspace root).

## Run

```
npm install
npm run dev      # dev server
npm run build    # static output in dist/
```
