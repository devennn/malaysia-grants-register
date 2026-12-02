/**
 * Post-build SEO/AEO pass (runs AFTER `vite build`, BEFORE inline-css).
 *
 * - Replaces the __SITE_URL__ tokens in dist/index.html with absolute URLs
 *   (canonical, og:url, og:image, twitter:image).
 * - Injects JSON-LD structured data: WebSite (+ SearchAction), the
 *   register as a Dataset with a downloadable CSV distribution, the
 *   publisher Organization, and an FAQPage mirroring the About section.
 * - Writes dist/sitemap.xml.
 * - Appends a `Sitemap:` line to dist/robots.txt.
 * - Ships src/data/grants.csv as dist/grants.csv (public data download).
 * - Injects the build date into the About section's <time id="site-updated">.
 *
 * All URLs come from src/lib/site-config.js — that file is the only place
 * a domain appears.
 */
import { readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { SITE_URL, SITE_NAME, DATA_VERIFIED, DATA_LICENSE } from '../src/lib/site-config.js';
import { loadGrants } from '../src/lib/loadGrants.js';

const trimSlash = (s) => s.replace(/\/+$/, '');
const base = trimSlash(SITE_URL);
if (!/^https?:\/\//.test(base)) throw new Error('SITE_URL must be an absolute http(s) URL');

const grants = await loadGrants();
const n = grants.length;
const today = new Date().toISOString().slice(0, 10);
const title = `${SITE_NAME} — Malaysian business grants & funding, kept current`;

/* ---------- 1. index.html: absolute URLs + JSON-LD ---------- */
const htmlPath = new URL('../dist/index.html', import.meta.url);
let html = readFileSync(htmlPath, 'utf8');

const ogImage = `${base}/icons/og-card.png`;
html = html.split('__SITE_URL__').join(base);

// JSON-LD is injected once, just before </head>, replacing any previous block.
const jsonLd = buildJsonLd();
const ldTag = `<script type="application/ld+json">\n${jsonLd}\n</script>`;
const ldRe = /<script type="application\/ld\+json">[\s\S]*?<\/script>/;
if (ldRe.test(html)) html = html.replace(ldRe, ldTag);
else html = html.replace('</head>', `${ldTag}\n  </head>`);

if (html.includes('__SITE_URL__')) throw new Error('unreplaced __SITE_URL__ token remains');

// About section: bump the "page last built" date.
const humanDate = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const timeRe = /<time id="site-updated" datetime="\d{4}-\d{2}-\d{2}">[^<]*<\/time>/;
if (timeRe.test(html)) html = html.replace(timeRe, `<time id="site-updated" datetime="${today}">${humanDate}</time>`);

writeFileSync(htmlPath, html);

function buildJsonLd() {
  const org = {
    '@type': 'Organization',
    '@id': `${base}/#org`,
    name: SITE_NAME,
    url: `${base}/`,
    logo: `${base}/icons/icon-512.png`,
    description: 'Independent editorial register of Malaysian business grants and funding.'
  };
  const faqs = [
    ['Is Geran an official government site?',
      'No. Geran is an independent register. Every entry links to the official provider page where you apply and verify the details.'],
    ['How current is the data?',
      `Entries are checked against the provider's official pages; the most recent verification pass completed ${DATA_VERIFIED}. Each entry shows its own "Data checked" date and a link to its source.`],
    ['Are all entries grants?',
      'No. Schemes that are loans or financing facilities, and interest subsidies, are labelled as such (Financing / Subsidy) in each entry rather than presented as outright grants.'],
    ['Can I reuse the data?',
      `Yes. Download the full register as CSV from ${base}/grants.csv and reuse it with attribution back to Geran, under the licence stated in the About section.`]
  ];
  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${base}/#website`,
      name: SITE_NAME,
      alternateName: 'Geran — Malaysian business grants & funding',
      url: `${base}/`,
      description: 'A working register of business grants, micro-financing schemes and matching funds available to Malaysian businesses.',
      inLanguage: 'en',
      publisher: { '@id': `${base}/#org` },
      potentialAction: {
        '@type': 'SearchAction',
        target: { '@type': 'EntryPoint', urlTemplate: `${base}/?q={search_term_string}` },
        'query-input': 'required name=search_term_string'
      }
    },
    org,
    {
      '@type': 'Dataset',
      '@id': `${base}/#dataset`,
      name: `Malaysian business grants & funding register (${n} entries)`,
      description: `A curated register of ${n} Malaysian business grants, financing schemes and matching funds: provider, provider type, category, eligibility, amount, deadline state, funding type, official apply link and per-entry source URL. Verified against official provider pages, most recently ${DATA_VERIFIED}.`,
      url: `${base}/`,
      creator: { '@id': `${base}/#org` },
      license: DATA_LICENSE,
      keywords: ['Malaysia', 'business grants', 'SME funding', 'financing schemes', 'government grants'],
      spatialCoverage: 'Malaysia',
      inLanguage: 'en',
      dateModified: DATA_VERIFIED,
      distribution: {
        '@type': 'DataDownload',
        encodingFormat: 'text/csv',
        contentUrl: `${base}/grants.csv`
      }
    },
    {
      '@type': 'FAQPage',
      '@id': `${base}/#faq`,
      mainEntity: faqs.map(([q, a]) => ({
        '@type': 'Question',
        name: q,
        acceptedAnswer: { '@type': 'Answer', text: a }
      }))
    }
  ];
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2);
}

/* ---------- 3. sitemap.xml ---------- */
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${base}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
writeFileSync(new URL('../dist/sitemap.xml', import.meta.url), sitemap);

/* ---------- 4. robots.txt with Sitemap line ---------- */
const robotsPath = new URL('../dist/robots.txt', import.meta.url);
let robots = existsSync(robotsPath) ? readFileSync(robotsPath, 'utf8') : 'User-agent: *\nAllow: /\n';
robots = robots.replace(/\n*Sitemap:.*\n?/g, '\n').trimEnd() + `\nSitemap: ${base}/sitemap.xml\n`;
writeFileSync(robotsPath, robots);

/* ---------- 5. public CSV download ---------- */
copyFileSync(new URL('../src/data/grants.csv', import.meta.url), new URL('../dist/grants.csv', import.meta.url));

console.log(`seo: canonical/social/JSON-LD from ${base} · sitemap.xml, robots Sitemap line, grants.csv (${n} rows), About updated ${today}`);
