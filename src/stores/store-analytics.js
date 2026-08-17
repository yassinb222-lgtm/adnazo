/**
 * Store Analytics (Phase 15.1)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./seller-marketplace-schema');
const sellerPlans = require('./seller-subscription-plans');

ensureSchema();

const metricsCache = new Map();

function trackMetric(storeId, metric, value = 1) {
    const key = `${storeId}:${metric}`;
    metricsCache.set(key, (metricsCache.get(key) || 0) + value);
}

function getStoreMetrics(storeId, ownerId) {
    const store = db.prepare('SELECT * FROM stores WHERE id = ? AND deleted_at IS NULL').get(storeId);
    if (!store) throw new Error('Store not found');

    const sub = sellerPlans.getUserSellerSubscription(store.owner_id);
    const limit = sub.plan.analyticsLimit;

    const views = store.view_count + (metricsCache.get(`${storeId}:views`) || 0);
    const clicks = metricsCache.get(`${storeId}:clicks`) || 0;
    const leads = metricsCache.get(`${storeId}:leads`) || 0;
    const revenue = metricsCache.get(`${storeId}:revenue`) || 0;

    const inventory = db.prepare(`
        SELECT name, quantity FROM inventory WHERE store_id = ? AND deleted_at IS NULL ORDER BY quantity DESC LIMIT 5
    `).all(storeId);

    const conversion = views > 0 ? Math.round((leads / views) * 10000) / 100 : 0;

    const result = {
        store_id: storeId,
        views,
        clicks,
        leads,
        conversion_rate: conversion,
        revenue,
        top_products: inventory.map(i => ({ name: i.name, quantity: i.quantity })),
        plan_tier: sub.plan_tier,
        analytics_limit: limit
    };

    if (limit >= 0 && views > limit && ownerId !== store.owner_id) {
        result.limited = true;
    }
    return result;
}

function getSellerDashboard(ownerId) {
    const stores = db.prepare(`
        SELECT id FROM stores WHERE owner_id = ? AND deleted_at IS NULL
    `).all(ownerId);
    return stores.map(s => getStoreMetrics(s.id, ownerId));
}

module.exports = {
    trackMetric,
    getStoreMetrics,
    getSellerDashboard,
    metricsCache
};
