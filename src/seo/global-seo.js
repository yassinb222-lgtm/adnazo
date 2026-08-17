/**
 * International SEO (Phase 15.5)
 */
const localizationService = require('../localization/localization-service');
const globalRegions = require('../location/global-regions');

const BASE_URL = process.env.ADNAZO_BASE_URL || 'https://adnazo.com';

function buildHreflangTags(path, locales = null) {
    const langs = locales || localizationService.getSupportedLanguages().map(l => l.code);
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const tags = langs.map(code => ({
        rel: 'alternate',
        hreflang: code,
        href: `${BASE_URL}${cleanPath}?lang=${code}`
    }));
    tags.push({ rel: 'alternate', hreflang: 'x-default', href: `${BASE_URL}${cleanPath}` });
    return tags;
}

function renderHreflangHtml(path, locales = null) {
    return buildHreflangTags(path, locales)
        .map(t => `<link rel="${t.rel}" hreflang="${t.hreflang}" href="${t.href}">`)
        .join('\n');
}

function buildCanonicalUrl(path, locale = null) {
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    if (locale && locale !== localizationService.DEFAULT_LANGUAGE) {
        return `${BASE_URL}${cleanPath}?lang=${locale}`;
    }
    return `${BASE_URL}${cleanPath}`;
}

function buildLocalizedMetadata({ title, description, path, locale, countryCode = null }) {
    const lang = localizationService.normalizeLocale(locale);
    const canonical = buildCanonicalUrl(path, lang);
    const hreflang = buildHreflangTags(path);
    const region = countryCode ? globalRegions.lookupRegion(countryCode) : null;
    return {
        title,
        description,
        canonical,
        hreflang,
        locale: lang,
        direction: localizationService.getDirection(lang),
        og: {
            title,
            description,
            url: canonical,
            locale: lang,
            site_name: 'Adnazo'
        },
        geo: region ? {
            country: region.country_code,
            city: region.city_name,
            timezone: region.timezone
        } : null
    };
}

function generateMultilingualSitemap(pages = []) {
    const defaultPages = ['/', '/search', '/stores', '/trending', '/nearby'];
    const paths = pages.length ? pages : defaultPages;
    const langs = localizationService.getSupportedLanguages().map(l => l.code);
    const entries = [];
    for (const path of paths) {
        for (const lang of langs) {
            entries.push({
                loc: `${BASE_URL}${path}?lang=${lang}`,
                hreflang: lang,
                changefreq: 'daily',
                priority: path === '/' ? 1.0 : 0.8
            });
        }
        entries.push({
            loc: `${BASE_URL}${path}`,
            hreflang: 'x-default',
            changefreq: 'daily',
            priority: path === '/' ? 1.0 : 0.8
        });
    }
    return entries;
}

function renderSitemapXml(entries) {
    const urls = entries.map(e => `
  <url>
    <loc>${e.loc}</loc>
    <changefreq>${e.changefreq || 'weekly'}</changefreq>
    <priority>${e.priority || 0.5}</priority>
  </url>`).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls}
</urlset>`;
}

function getCountryTargetingMeta(countryCode) {
    const countries = globalRegions.getCountries();
    const country = countries.find(c => c.country_code === countryCode);
    if (!country) return null;
    return {
        country_code: countryCode,
        country_name: country.country_name,
        continent: country.continent,
        hreflang: localizationService.detectLocale({ countryCode }),
        tax_zones: globalRegions.getTaxZones(countryCode)
    };
}

function generateSeoHead(options) {
    const meta = buildLocalizedMetadata(options);
    const hreflangHtml = meta.hreflang
        .map(t => `<link rel="${t.rel}" hreflang="${t.hreflang}" href="${t.href}">`)
        .join('\n');
    return `
<title>${meta.title}</title>
<meta name="description" content="${meta.description}">
<link rel="canonical" href="${meta.canonical}">
<meta property="og:title" content="${meta.og.title}">
<meta property="og:description" content="${meta.og.description}">
<meta property="og:url" content="${meta.og.url}">
<meta property="og:locale" content="${meta.locale}">
<meta name="language" content="${meta.locale}">
${hreflangHtml}
`.trim();
}

module.exports = {
    BASE_URL,
    buildHreflangTags, renderHreflangHtml, buildCanonicalUrl,
    buildLocalizedMetadata, generateMultilingualSitemap, renderSitemapXml,
    getCountryTargetingMeta, generateSeoHead
};
