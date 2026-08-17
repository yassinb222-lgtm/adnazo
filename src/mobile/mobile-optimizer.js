/**
 * Mobile Optimizer (Phase 14.4)
 *
 * Lightweight payloads, field filtering, image size optimization,
 * and mobile caching hints for React Native clients.
 */
const MOBILE_AD_FIELDS = [
    'id', 'title', 'description', 'category', 'country', 'city',
    'brand', 'platform', 'image_url', 'video_url', 'status',
    'views', 'favorites', 'created_at', 'is_featured'
];

const MOBILE_USER_FIELDS = [
    'id', 'full_name', 'email', 'role', 'language', 'created_at'
];

const MOBILE_PRODUCT_FIELDS = [
    'id', 'name', 'brand', 'category', 'image_url', 'price', 'created_at'
];

const IMAGE_SIZES = {
    thumbnail: { width: 150, height: 150, suffix: '_thumb' },
    small: { width: 320, height: 240, suffix: '_sm' },
    medium: { width: 640, height: 480, suffix: '_md' },
    large: { width: 1280, height: 960, suffix: '_lg' }
};

const CACHE_HINTS = {
    STATIC: { 'Cache-Control': 'public, max-age=86400' },
    FEED: { 'Cache-Control': 'public, max-age=300' },
    PROFILE: { 'Cache-Control': 'private, max-age=60' },
    RECOMMENDATIONS: { 'Cache-Control': 'private, max-age=180' },
    NO_CACHE: { 'Cache-Control': 'no-store' }
};

function filterFields(obj, allowedFields) {
    if (!obj || typeof obj !== 'object') return obj;
    const result = {};
    for (const field of allowedFields) {
        if (obj[field] !== undefined) result[field] = obj[field];
    }
    return result;
}

function truncateText(text, maxLength = 200) {
    if (!text) return '';
    const str = String(text);
    if (str.length <= maxLength) return str;
    return str.slice(0, maxLength - 3) + '...';
}

function optimizeImageUrl(url, size = 'medium') {
    if (!url) return null;
    const config = IMAGE_SIZES[size] || IMAGE_SIZES.medium;

    // CDN transform hint (compatible with existing cdn-config patterns)
    if (url.includes('cdn.') || url.includes('cloudflare')) {
        return `${url}?width=${config.width}&height=${config.height}&fit=cover`;
    }

    // Local / relative URLs — append size hint for client-side selection
    if (url.startsWith('/')) {
        return { url, size: config, suggestedWidth: config.width, suggestedHeight: config.height };
    }

    return url;
}

function optimizeAd(ad, options = {}) {
    if (!ad) return null;

    const size = options.imageSize || 'medium';
    const filtered = filterFields(ad, options.fields || MOBILE_AD_FIELDS);

    if (filtered.description) {
        filtered.description = truncateText(filtered.description, options.maxDescriptionLength || 200);
    }

    if (filtered.image_url) {
        filtered.image_url = optimizeImageUrl(filtered.image_url, size);
        filtered.image_thumbnail = optimizeImageUrl(ad.image_url, 'thumbnail');
    }

    return filtered;
}

function optimizeAds(ads, options = {}) {
    if (!Array.isArray(ads)) return [];
    return ads.map((ad) => optimizeAd(ad, options));
}

function optimizeUser(user, options = {}) {
    if (!user) return null;
    const filtered = filterFields(user, options.fields || MOBILE_USER_FIELDS);
    delete filtered.password;
    return filtered;
}

function optimizeProduct(product, options = {}) {
    if (!product) return null;
    const filtered = filterFields(product, options.fields || MOBILE_PRODUCT_FIELDS);
    if (filtered.image_url) {
        filtered.image_url = optimizeImageUrl(filtered.image_url, options.imageSize || 'small');
    }
    return filtered;
}

function optimizeDashboard(data) {
    return {
        stats: data.stats || {},
        recentAds: optimizeAds(data.recentAds || [], { imageSize: 'thumbnail' }),
        notifications: (data.notifications || []).slice(0, 10),
        cacheHint: 'FEED'
    };
}

function optimizeRecommendations(recommendations, options = {}) {
    const ads = Array.isArray(recommendations) ? recommendations : (recommendations.ads || []);
    return {
        ads: optimizeAds(ads, { imageSize: options.imageSize || 'medium' }),
        count: ads.length,
        cacheHint: 'RECOMMENDATIONS'
    };
}

function getCacheHeaders(hint) {
    return CACHE_HINTS[hint] || CACHE_HINTS.NO_CACHE;
}

function applyCacheHeaders(res, hint) {
    const headers = getCacheHeaders(hint);
    for (const [key, value] of Object.entries(headers)) {
        res.setHeader(key, value);
    }
    res.setHeader('X-Mobile-Optimized', 'true');
}

function buildPaginationMeta(items, page, limit, total) {
    return {
        page: page || 1,
        limit: limit || items.length,
        total: total || items.length,
        hasMore: total ? (page * limit) < total : false
    };
}

function lightweightPayload(data, type = 'generic') {
    const serializers = {
        ad: (d) => optimizeAd(d),
        ads: (d) => optimizeAds(d),
        user: (d) => optimizeUser(d),
        product: (d) => optimizeProduct(d),
        dashboard: (d) => optimizeDashboard(d),
        recommendations: (d) => optimizeRecommendations(d)
    };

    const serializer = serializers[type];
    return serializer ? serializer(data) : data;
}

module.exports = {
    MOBILE_AD_FIELDS,
    MOBILE_USER_FIELDS,
    MOBILE_PRODUCT_FIELDS,
    IMAGE_SIZES,
    CACHE_HINTS,
    filterFields,
    truncateText,
    optimizeImageUrl,
    optimizeAd,
    optimizeAds,
    optimizeUser,
    optimizeProduct,
    optimizeDashboard,
    optimizeRecommendations,
    getCacheHeaders,
    applyCacheHeaders,
    buildPaginationMeta,
    lightweightPayload
};
