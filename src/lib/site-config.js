/**
 * Single source of truth for the public site URL.
 *
 * Everything that needs an absolute URL is derived from SITE_URL at build
 * time (canonical link, og:url, og:image, twitter:image, the Sitemap:
 * line in robots.txt, sitemap.xml, the JSON-LD blocks and the CSV
 * download link in the About section). Swap this ONE line on launch day,
 * rebuild and redeploy — nothing else references a domain anywhere.
 *
 * Launch-day change:
 *   export const SITE_URL = 'https://your-domain.my';
 */
export const SITE_URL = 'https://malaysia-grants-register-production.up.railway.app';

export const SITE_NAME = 'Geran';
/** Human-readable dataset + page copy date, edited with each data refresh. */
export const DATA_VERIFIED = '2026-11-26';
/** Human-readable licence URL for the compiled dataset (see About). */
export const DATA_LICENSE = 'https://creativecommons.org/licenses/by/4.0/';
