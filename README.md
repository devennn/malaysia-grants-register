# Geran

*Geran* — Malay for "grant" — is an editorial register of Malaysian business grants and funding. Vite + vanilla JS — no framework, no runtime dependencies. Reads one CSV and renders it.

## Launch-day domain swap (ONE line)

Everything that needs an absolute URL is generated from a single constant:

```js
// src/lib/site-config.js
export const SITE_URL = 'https://malaysia-grants-register-production.up.railway.app';
```

On launch day, change that ONE line (`export const SITE_URL = 'https://your-domain.my';`), rebuild and redeploy. It drives:

- `<link rel="canonical">`, `og:url`, `og:image`, `twitter:image` in the built HTML,
- `sitemap.xml` (all `<loc>` URLs) and the `Sitemap:` line in `robots.txt`,
- the JSON-LD blocks (WebSite, Organization, Dataset, FAQPage) — including the `SearchAction` target and the Dataset `license`/distribution links,
- the About section's `grants.csv` download link.

`public/manifest.webmanifest` uses relative `start_url`/`scope` (`"./"`) on purpose — it is domain-agnostic and needs no change.

## SEO / AEO — what the build produces

`scripts/seo.mjs` runs as part of `npm run build` (after `vite build`):

- stamps absolute URLs from `SITE_URL` into `dist/index.html` (canonical, og:, twitter:),
- injects one JSON-LD `@graph`: WebSite (+ SearchAction — `?q=` is a real, supported entry point: it prefills the search box), the publisher Organization, the register as a **Dataset** (keywords, `spatialCoverage: MY`, `dateModified` = data verification date, CSV distribution at `/grants.csv`, licence CC BY 4.0), and an FAQPage mirroring the About section's visible Q&A,
- writes `dist/sitemap.xml` and the `Sitemap:` line in `dist/robots.txt`,
- ships `src/data/grants.csv` as a public download at `dist/grants.csv`,
- bumps the About section's "page last built" `<time id="site-updated">`.

The About/data-methodology section (bottom of the page) states where the data comes from, how current it is (data-verified date + build date), how financing/subsidy entries are labelled, the CSV download and the human-readable licence note.

A self-contained custom 404 ships at `dist/404.html` (no external assets, so it renders correctly at any path).

> Host note: Railway's static server (`railway-hikari`) SPA-falls back to `index.html`
> with HTTP 200 for unknown paths, so deep links soft-404 rather than serving
> `404.html`. The page is reachable at `/404.html`. To return real 404 statuses,
> add a server rewrite (`/404.html` → 404, everything else → `index.html`) when
> configuring the custom domain on launch day.

## External links (checked 2026-12-02)

All 34 unique `apply_url`/`source_url` endpoints were re-checked (`runs/check_links.py`): 33 respond 200 in an automated check (the kpkm portal serves 200 in a browser; its TLS chain fails a strict Python check). `www.smecorp.gov.my` (apply + source for the TUBE and SME Corp entries) is behind a Cloudflare "Just a moment…" human check and returns 403 to automated clients — the URL itself is the official one and loads for human visitors once the challenge is passed.

## Lighthouse (Chrome for Testing 158, Lighthouse 13.6.0)

Launch build (2 December 2026, includes About section, JSON-LD and 404 page):

- Throttled (7 runs, identical build): best **95**, typical 79–95 — machine-load
  dependent, TBT varies with the 0.5-CPU container.
- Unthrottled (full machine speed): **100 / 100 / 100 / 100**, TBT 0 ms.

Raw JSON evidence in `lighthouse/new/` (`SCORES.json`, `best-throttled-run-95.json`,
`run-unthrottled.json`); the previous pre-launch runs are kept in `lighthouse/`.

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
