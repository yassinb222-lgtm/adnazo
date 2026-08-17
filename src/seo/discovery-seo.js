/**
 * Discovery SEO (Phase 15.3)
 */
const branding = require('../config/branding');

function buildCategoryPage(category, ads = []) {
    return {
        title: `${category} — ${branding.appName}`,
        description: `Browse ${category} listings on ${branding.appName}. ${ads.length} active listings.`,
        canonical: `${branding.siteUrl}/category/${encodeURIComponent(category)}`,
        schema: {
            '@context': 'https://schema.org',
            '@type': 'CollectionPage',
            name: category,
            numberOfItems: ads.length,
            provider: { '@type': 'Organization', name: branding.appName }
        }
    };
}

function buildStorePage(store) {
    return {
        title: `${store.name} — ${branding.appName}`,
        description: store.description || `Shop at ${store.name} on ${branding.appName}`,
        canonical: `${branding.siteUrl}/store/${store.slug}`,
        schema: {
            '@context': 'https://schema.org',
            '@type': 'Store',
            name: store.name,
            url: `${branding.siteUrl}/store/${store.slug}`,
            image: store.logo_url || undefined
        }
    };
}

function buildSearchLandingPage(query, resultCount = 0) {
    return {
        title: `"${query}" — Search Results | ${branding.appName}`,
        description: `Find ${query} on ${branding.appName}. ${resultCount} results.`,
        canonical: `${branding.siteUrl}/search?q=${encodeURIComponent(query)}`,
        schema: {
            '@context': 'https://schema.org',
            '@type': 'SearchResultsPage',
            name: query,
            numberOfItems: resultCount
        }
    };
}

function buildTrendingLandingPage(keywords = []) {
    return {
        title: `Trending on ${branding.appName}`,
        description: `Discover trending searches: ${keywords.slice(0, 5).join(', ')}`,
        canonical: `${branding.siteUrl}/trending`,
        schema: {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: 'Trending',
            about: keywords.map(k => ({ '@type': 'Thing', name: k.query || k }))
        }
    };
}

module.exports = {
    buildCategoryPage,
    buildStorePage,
    buildSearchLandingPage,
    buildTrendingLandingPage
};
