/**
 * Post-build SEO/AEO pass (runs AFTER `vite build`, BEFORE inline-css).
 *
 * - Replaces the __SITE_URL__ tokens in dist/index.html with absolute URLs
 *   (canonical, og:url, og:image, twitter:image).
 * - Injects JSON-LD structured data: WebSite (+ SearchAction), the site as
 *   a Dataset with a publisher Organization.
 * - Writes dist/sitemap.xml.
 * - Appends a `Sitemap:` line to dist/robots.txt.
 *
 * All URLs come from src/lib/site-config.js — that file is the only place
 * a domain appears.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { SITE_URL, SITE_NAME, DATA_VERIFIED } from '../src/lib/site-config.js';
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

writeFileSync(htmlPath, html);

function buildJsonLd() {
  const org = {
    '@type': 'Organization',
    '@id': `${base}/#org`,
    name: SITE_NAME,
    url: `${base}/`,
    logo: `${base}/icons/icon-512.png`
  };
  const graph = [
    {
      '@type': 'WebSite',
      '@id': `${base}/#website`,
      name: SITE_NAME,
      alternateName: 'Geran — Malaysian business grants & funding',
      url: `${base}/`,
      description: 'Grants, financing schemes and funding programmes for Malaysian businesses.',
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
      name: `Malaysian business grants & funding (${n} entries)`,
      description: `${n} Malaysian business grants, financing schemes and funding programmes: provider, eligibility, amount, deadline state and official application link.`,
      url: `${base}/`,
      creator: { '@id': `${base}/#org` },
      keywords: ['Malaysia', 'business grants', 'SME funding', 'financing schemes', 'government grants'],
      spatialCoverage: 'Malaysia',
      inLanguage: 'en',
      dateModified: DATA_VERIFIED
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

/* ---------- 5. done ---------- */

console.log(`seo: canonical/social/JSON-LD from ${base} · sitemap.xml, robots Sitemap line`);
