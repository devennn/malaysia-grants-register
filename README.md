# The Grants Register

Editorial register of Malaysian business grants. Vite + vanilla JS — no framework,
no runtime dependencies. Reads one CSV and renders it.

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
