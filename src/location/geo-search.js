/**
 * Geo Search (Phase 15.3)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../search/discovery-platform-schema');
const { haversineKm } = require('../search/ranking-engine');

ensureSchema();

function searchNearbyAds(lat, lng, radiusKm = 25, options = {}) {
    const limit = Math.min(options.limit || 20, 100);
    let ads = db.prepare(`
        SELECT * FROM ads WHERE (status = 'active' OR status IS NULL)
          AND latitude IS NOT NULL AND longitude IS NOT NULL
    `).all();

    if (options.country) ads = ads.filter(a => a.country === options.country);
    if (options.city) ads = ads.filter(a => a.city === options.city);
    if (options.region) ads = ads.filter(a => a.region === options.region);

    return ads
        .map(ad => ({
            ...ad,
            distance_km: Math.round(haversineKm(lat, lng, ad.latitude, ad.longitude) * 100) / 100
        }))
        .filter(ad => ad.distance_km <= radiusKm)
        .sort((a, b) => a.distance_km - b.distance_km)
        .slice(0, limit);
}

function searchNearbyStores(lat, lng, radiusKm = 25, options = {}) {
    const limit = Math.min(options.limit || 20, 100);
    let stores = db.prepare(`
        SELECT * FROM stores WHERE deleted_at IS NULL AND status = 'active'
          AND latitude IS NOT NULL AND longitude IS NOT NULL
    `).all();

    if (options.country) stores = stores.filter(s => s.country === options.country);
    if (options.city) stores = stores.filter(s => s.city === options.city);
    if (options.region) stores = stores.filter(s => s.region === options.region);

    return stores
        .map(store => ({
            ...store,
            distance_km: Math.round(haversineKm(lat, lng, store.latitude, store.longitude) * 100) / 100
        }))
        .filter(s => s.distance_km <= radiusKm)
        .sort((a, b) => a.distance_km - b.distance_km)
        .slice(0, limit);
}

function filterByLocation(items, { country, city, region } = {}) {
    let result = items;
    if (country) result = result.filter(i => i.country === country);
    if (city) result = result.filter(i => i.city === city);
    if (region) result = result.filter(i => i.region === region);
    return result;
}

function geoRank(items, lat, lng) {
    return items.map(item => {
        if (item.latitude == null || item.longitude == null) {
            return { ...item, geoScore: 0, distance_km: null };
        }
        const dist = haversineKm(lat, lng, item.latitude, item.longitude);
        return {
            ...item,
            distance_km: Math.round(dist * 100) / 100,
            geoScore: Math.max(0, 100 - dist * 2)
        };
    }).sort((a, b) => (b.geoScore || 0) - (a.geoScore || 0));
}

module.exports = {
    searchNearbyAds,
    searchNearbyStores,
    filterByLocation,
    geoRank,
    haversineKm
};
