/**
 * Analytics Event Tracker (Phase 14.5)
 *
 * Unified analytics event tracking with async batching.
 * Writes to existing analytics_events table (preserves legacy schema).
 */
const { db } = require('../../db');

const EVENT_TYPES = {
    PAGE_VIEW: 'page_view',
    AD_VIEW: 'ad_view',
    AD_CLICK: 'ad_click',
    SEARCH: 'search',
    FAVORITE: 'favorite',
    MESSAGE: 'message',
    PURCHASE: 'purchase',
    SUBSCRIPTION_UPGRADE: 'subscription_upgrade',
    USER_REGISTRATION: 'user_registration',
    REVIEW_CREATED: 'review_created',
    REVIEW_UPDATED: 'review_updated',
    REPUTATION_CHANGE: 'reputation_change',
    VERIFICATION_COMPLETED: 'verification_completed',
    FRAUD_EVENT: 'fraud_event',
    DISPUTE_OPENED: 'dispute_opened',
    DISPUTE_RESOLVED: 'dispute_resolved',
    STORE_CREATED: 'store_created',
    STORE_VISIT: 'store_visit',
    PRODUCT_VIEW: 'product_view',
    FEATURED_PURCHASE: 'featured_purchase',
    CART_ADD: 'cart_add',
    CART_REMOVE: 'cart_remove',
    CART_MERGE: 'cart_merge',
    CHECKOUT_START: 'checkout_start',
    CHECKOUT_COMPLETE: 'checkout_complete',
    ORDER_CREATED: 'order_created',
    ORDER_CANCELLED: 'order_cancelled',
    ORDER_REFUNDED: 'order_refunded',
    ORDER_STATUS_CHANGE: 'order_status_change',
    REVENUE: 'revenue',
    FULFILLMENT_EVENT: 'fulfillment_event',
    SEARCH_ZERO_RESULTS: 'search_zero_results',
    SEARCH_CLICK: 'search_click',
    SEARCH_CONVERSION: 'search_conversion',
    SEARCH_TRENDING: 'search_trending',
    CAMPAIGN_CREATED: 'campaign_created',
    CAMPAIGN_IMPRESSION: 'campaign_impression',
    CAMPAIGN_CLICK: 'campaign_click',
    CAMPAIGN_CONVERSION: 'campaign_conversion',
    PROMOTION_PURCHASE: 'promotion_purchase',
    LANGUAGE_USAGE: 'language_usage',
    COUNTRY_USAGE: 'country_usage',
    CURRENCY_USAGE: 'currency_usage',
    REGIONAL_REVENUE: 'regional_revenue',
    LOCALIZATION_EFFECTIVENESS: 'localization_effectiveness',
    AI_INTERACTION: 'ai_interaction',
    AI_RECOMMENDATION_CLICK: 'ai_recommendation_click',
    AI_SEARCH_SUCCESS: 'ai_search_success',
    AI_LISTING_OPTIMIZED: 'ai_listing_optimized',
    AI_ASSISTANT_ENGAGEMENT: 'ai_assistant_engagement',
    AI_CONVERSION: 'ai_conversion'
};

const FLUSH_INTERVAL_MS = 500;
const MAX_BATCH_SIZE = 100;
const MAX_QUEUE_SIZE = 10000;

let queue = [];
let flushTimer = null;
let stats = { collected: 0, flushed: 0, dropped: 0, errors: 0 };

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS analytics_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            event_type VARCHAR(100),
            target_type VARCHAR(100),
            target_id INTEGER,
            platform VARCHAR(50),
            city VARCHAR(100),
            country VARCHAR(100),
            device TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_analytics_events_user_id ON analytics_events(user_id);
        CREATE INDEX IF NOT EXISTS idx_analytics_events_event_type ON analytics_events(event_type);
        CREATE INDEX IF NOT EXISTS idx_analytics_events_created_at ON analytics_events(created_at);
    `);
}

ensureSchema();

function normalizeEvent(event) {
    const meta = {
        sessionId: event.sessionId ?? event.session_id ?? null,
        page: event.page ?? null,
        value: event.value ?? null,
        context: event.context ?? null
    };
    return {
        user_id: event.userId ?? event.user_id ?? null,
        event_type: event.eventType ?? event.event_type,
        target_type: event.entityType ?? event.entity_type ?? event.target_type ?? null,
        target_id: event.entityId ?? event.entity_id ?? event.target_id ?? null,
        platform: event.platform ?? event.page ?? null,
        city: event.city ?? null,
        country: event.country ?? null,
        device: JSON.stringify(meta)
    };
}

function scheduleFlush() {
    if (flushTimer) return;
    flushTimer = setTimeout(() => {
        flushTimer = null;
        flushQueue().catch(() => {});
    }, FLUSH_INTERVAL_MS);
}

function enqueue(event) {
    if (queue.length >= MAX_QUEUE_SIZE) {
        stats.dropped++;
        return false;
    }
    queue.push(normalizeEvent(event));
    stats.collected++;
    if (queue.length >= MAX_BATCH_SIZE) {
        flushQueue().catch(() => {});
    } else {
        scheduleFlush();
    }
    return true;
}

async function flushQueue() {
    if (queue.length === 0) return 0;

    const batch = queue.splice(0, MAX_BATCH_SIZE);
    const insert = db.prepare(`
        INSERT INTO analytics_events
            (user_id, event_type, target_type, target_id, platform, city, country, device)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    try {
        const transaction = db.transaction((events) => {
            for (const evt of events) {
                insert.run(
                    evt.user_id, evt.event_type, evt.target_type, evt.target_id,
                    evt.platform, evt.city, evt.country, evt.device
                );
            }
        });
        transaction(batch);
        stats.flushed += batch.length;
    } catch (err) {
        stats.errors++;
        if (queue.length + batch.length <= MAX_QUEUE_SIZE) {
            queue.unshift(...batch);
        }
    }

    if (queue.length > 0) scheduleFlush();
    return batch.length;
}

function track(eventType, data = {}) {
    setImmediate(() => {
        try {
            enqueue({ ...data, event_type: eventType });
        } catch (_) {
            stats.errors++;
        }
    });
}

function trackPageView(page, userId = null, context = {}) {
    track(EVENT_TYPES.PAGE_VIEW, { userId, page, platform: page, context });
}

function trackAdView(adId, userId = null, context = {}) {
    track(EVENT_TYPES.AD_VIEW, { userId, entityType: 'ad', entityId: adId, context });
}

function trackAdClick(adId, userId = null, context = {}) {
    track(EVENT_TYPES.AD_CLICK, { userId, entityType: 'ad', entityId: adId, context });
}

function trackSearch(query, userId = null, context = {}) {
    track(EVENT_TYPES.SEARCH, { userId, entityType: 'search', context: { query, ...context } });
}

function trackFavorite(itemId, userId, entityType = 'ad', context = {}) {
    track(EVENT_TYPES.FAVORITE, { userId, entityType, entityId: itemId, context });
}

function trackMessage(messageId, userId, context = {}) {
    track(EVENT_TYPES.MESSAGE, { userId, entityType: 'message', entityId: messageId, context });
}

function trackPurchase(orderId, userId, amount = null, context = {}) {
    track(EVENT_TYPES.PURCHASE, {
        userId, entityType: 'order', entityId: orderId, value: amount, context
    });
}

function trackSubscriptionUpgrade(userId, planId, amount = null, context = {}) {
    track(EVENT_TYPES.SUBSCRIPTION_UPGRADE, {
        userId, entityType: 'subscription', entityId: planId, value: amount, context
    });
}

function trackUserRegistration(userId, context = {}) {
    track(EVENT_TYPES.USER_REGISTRATION, { userId, entityType: 'user', entityId: userId, context });
}

function trackReviewCreated(reviewId, userId, context = {}) {
    track(EVENT_TYPES.REVIEW_CREATED, { userId, entityType: 'review', entityId: reviewId, context });
}

function trackReviewUpdated(reviewId, userId, context = {}) {
    track(EVENT_TYPES.REVIEW_UPDATED, { userId, entityType: 'review', entityId: reviewId, context });
}

function trackReputationChange(userId, eventType, context = {}) {
    track(EVENT_TYPES.REPUTATION_CHANGE, { userId, entityType: 'reputation', context: { eventType, ...context } });
}

function trackVerificationCompleted(userId, verificationType, context = {}) {
    track(EVENT_TYPES.VERIFICATION_COMPLETED, { userId, entityType: 'verification', context: { verificationType, ...context } });
}

function trackFraudEvent(userId, flagType, context = {}) {
    track(EVENT_TYPES.FRAUD_EVENT, { userId, entityType: 'fraud', context: { flagType, ...context } });
}

function trackDisputeOpened(disputeId, userId, context = {}) {
    track(EVENT_TYPES.DISPUTE_OPENED, { userId, entityType: 'dispute', entityId: disputeId, context });
}

function trackDisputeResolved(disputeId, userId, context = {}) {
    track(EVENT_TYPES.DISPUTE_RESOLVED, { userId, entityType: 'dispute', entityId: disputeId, context });
}

function trackStoreCreated(storeId, userId, context = {}) {
    track(EVENT_TYPES.STORE_CREATED, { userId, entityType: 'store', entityId: storeId, context });
}

function trackStoreVisit(storeId, userId = null, context = {}) {
    track(EVENT_TYPES.STORE_VISIT, { userId, entityType: 'store', entityId: storeId, context });
}

function trackProductView(productId, userId = null, context = {}) {
    track(EVENT_TYPES.PRODUCT_VIEW, { userId, entityType: 'product', entityId: productId, context });
}

function trackFeaturedPurchase(storeId, userId, context = {}) {
    track(EVENT_TYPES.FEATURED_PURCHASE, { userId, entityType: 'featured', entityId: storeId, context });
}

function trackCartAdd(cartId, userId, context = {}) {
    track(EVENT_TYPES.CART_ADD, { userId, entityType: 'cart', entityId: cartId, context });
}

function trackCartRemove(cartId, userId, context = {}) {
    track(EVENT_TYPES.CART_REMOVE, { userId, entityType: 'cart', entityId: cartId, context });
}

function trackCartMerge(cartId, userId, context = {}) {
    track(EVENT_TYPES.CART_MERGE, { userId, entityType: 'cart', entityId: cartId, context });
}

function trackCheckoutStart(cartId, userId, context = {}) {
    track(EVENT_TYPES.CHECKOUT_START, { userId, entityType: 'checkout', entityId: cartId, context });
}

function trackCheckoutComplete(cartId, userId, context = {}) {
    track(EVENT_TYPES.CHECKOUT_COMPLETE, { userId, entityType: 'checkout', entityId: cartId, context });
}

function trackOrderCreated(orderId, userId, context = {}) {
    track(EVENT_TYPES.ORDER_CREATED, { userId, entityType: 'order', entityId: orderId, context });
}

function trackOrderCancelled(orderId, userId, context = {}) {
    track(EVENT_TYPES.ORDER_CANCELLED, { userId, entityType: 'order', entityId: orderId, context });
}

function trackOrderRefunded(orderId, userId, context = {}) {
    track(EVENT_TYPES.ORDER_REFUNDED, { userId, entityType: 'order', entityId: orderId, context });
}

function trackOrderStatusChange(orderId, userId, context = {}) {
    track(EVENT_TYPES.ORDER_STATUS_CHANGE, { userId, entityType: 'order', entityId: orderId, context });
}

function trackRevenue(orderId, userId, amount, context = {}) {
    track(EVENT_TYPES.REVENUE, { userId, entityType: 'order', entityId: orderId, value: amount, context });
}

function trackFulfillmentEvent(orderId, userId, context = {}) {
    track(EVENT_TYPES.FULFILLMENT_EVENT, { userId, entityType: 'fulfillment', entityId: orderId, context });
}

function trackSearchZeroResults(query, userId = null, context = {}) {
    track(EVENT_TYPES.SEARCH_ZERO_RESULTS, { userId, entityType: 'search', context: { query, ...context } });
}

function trackSearchClick(query, userId = null, context = {}) {
    track(EVENT_TYPES.SEARCH_CLICK, { userId, entityType: 'search', context: { query, ...context } });
}

function trackSearchConversion(query, revenue = 0, userId = null, context = {}) {
    track(EVENT_TYPES.SEARCH_CONVERSION, { userId, entityType: 'search', value: revenue, context: { query, ...context } });
}

function trackSearchTrending(keyword, userId = null, context = {}) {
    track(EVENT_TYPES.SEARCH_TRENDING, { userId, entityType: 'search', context: { keyword, ...context } });
}

function trackCampaignCreated(campaignId, userId, context = {}) {
    track(EVENT_TYPES.CAMPAIGN_CREATED, { userId, entityType: 'campaign', entityId: campaignId, context });
}

function trackCampaignImpression(campaignId, userId = null, context = {}) {
    track(EVENT_TYPES.CAMPAIGN_IMPRESSION, { userId, entityType: 'campaign', entityId: campaignId, context });
}

function trackCampaignClick(campaignId, userId = null, context = {}) {
    track(EVENT_TYPES.CAMPAIGN_CLICK, { userId, entityType: 'campaign', entityId: campaignId, context });
}

function trackCampaignConversion(campaignId, userId, amount = null, context = {}) {
    track(EVENT_TYPES.CAMPAIGN_CONVERSION, { userId, entityType: 'campaign', entityId: campaignId, value: amount, context });
}

function trackPromotionPurchase(promotionId, userId, context = {}) {
    track(EVENT_TYPES.PROMOTION_PURCHASE, { userId, entityType: 'promotion', entityId: promotionId, context });
}

function trackLanguageUsage(locale, userId = null, context = {}) {
    track(EVENT_TYPES.LANGUAGE_USAGE, { userId, entityType: 'locale', context: { locale, ...context } });
}

function trackCountryUsage(countryCode, userId = null, context = {}) {
    track(EVENT_TYPES.COUNTRY_USAGE, { userId, entityType: 'country', context: { country_code: countryCode, ...context } });
}

function trackCurrencyUsage(currency, userId = null, context = {}) {
    track(EVENT_TYPES.CURRENCY_USAGE, { userId, entityType: 'currency', context: { currency, ...context } });
}

function trackRegionalRevenue(region, amount, userId = null, context = {}) {
    track(EVENT_TYPES.REGIONAL_REVENUE, { userId, entityType: 'region', value: amount, context: { region, ...context } });
}

function trackLocalizationEffectiveness(metric, value, userId = null, context = {}) {
    track(EVENT_TYPES.LOCALIZATION_EFFECTIVENESS, { userId, entityType: 'localization', value, context: { metric, ...context } });
}

function trackAiInteraction(intent, userId = null, context = {}) {
    track(EVENT_TYPES.AI_INTERACTION, { userId, entityType: 'ai', context: { intent, ...context } });
}

function trackAiRecommendationClick(entityId, userId = null, context = {}) {
    track(EVENT_TYPES.AI_RECOMMENDATION_CLICK, { userId, entityType: 'recommendation', entityId, context });
}

function trackAiSearchSuccess(success, userId = null, context = {}) {
    track(EVENT_TYPES.AI_SEARCH_SUCCESS, { userId, entityType: 'ai_search', context: { success, ...context } });
}

function trackAiListingOptimized(adId, userId = null, context = {}) {
    track(EVENT_TYPES.AI_LISTING_OPTIMIZED, { userId, entityType: 'listing', entityId: adId, context });
}

function trackAiAssistantEngagement(sessionId, userId = null, context = {}) {
    track(EVENT_TYPES.AI_ASSISTANT_ENGAGEMENT, { userId, entityType: 'ai_session', entityId: sessionId, context });
}

function trackAiConversion(userId, amount = null, context = {}) {
    track(EVENT_TYPES.AI_CONVERSION, { userId, entityType: 'ai', value: amount, context });
}

function getStats() {
    return { ...stats, queueSize: queue.length };
}

function resetStats() {
    stats = { collected: 0, flushed: 0, dropped: 0, errors: 0 };
}

async function flush() {
    return flushQueue();
}

function countEvents(eventType, since = null) {
    if (since) {
        return db.prepare(
            'SELECT COUNT(*) AS c FROM analytics_events WHERE event_type = ? AND created_at >= ?'
        ).get(eventType, since).c;
    }
    return db.prepare(
        'SELECT COUNT(*) AS c FROM analytics_events WHERE event_type = ?'
    ).get(eventType).c;
}

function countUniqueUsers(since) {
    return db.prepare(
        'SELECT COUNT(DISTINCT user_id) AS c FROM analytics_events WHERE user_id IS NOT NULL AND created_at >= ?'
    ).get(since).c;
}

function getEventValue(eventType) {
    const rows = db.prepare(
        `SELECT device FROM analytics_events WHERE event_type = ? AND device IS NOT NULL ORDER BY id DESC LIMIT 1`
    ).all(eventType);
    for (const row of rows) {
        try {
            const meta = JSON.parse(row.device);
            if (meta.value != null) return meta.value;
        } catch (_) {}
    }
    return null;
}

module.exports = {
    EVENT_TYPES,
    ensureSchema,
    track,
    trackPageView,
    trackAdView,
    trackAdClick,
    trackSearch,
    trackFavorite,
    trackMessage,
    trackPurchase,
    trackSubscriptionUpgrade,
    trackUserRegistration,
    trackReviewCreated,
    trackReviewUpdated,
    trackReputationChange,
    trackVerificationCompleted,
    trackFraudEvent,
    trackDisputeOpened,
    trackDisputeResolved,
    trackStoreCreated,
    trackStoreVisit,
    trackProductView,
    trackFeaturedPurchase,
    trackCartAdd,
    trackCartRemove,
    trackCartMerge,
    trackCheckoutStart,
    trackCheckoutComplete,
    trackOrderCreated,
    trackOrderCancelled,
    trackOrderRefunded,
    trackOrderStatusChange,
    trackRevenue,
    trackFulfillmentEvent,
    trackSearchZeroResults,
    trackSearchClick,
    trackSearchConversion,
    trackSearchTrending,
    trackCampaignCreated,
    trackCampaignImpression,
    trackCampaignClick,
    trackCampaignConversion,
    trackPromotionPurchase,
    trackLanguageUsage,
    trackCountryUsage,
    trackCurrencyUsage,
    trackRegionalRevenue,
    trackLocalizationEffectiveness,
    trackAiInteraction,
    trackAiRecommendationClick,
    trackAiSearchSuccess,
    trackAiListingOptimized,
    trackAiAssistantEngagement,
    trackAiConversion,
    flush,
    flushQueue,
    enqueue,
    getStats,
    resetStats,
    countEvents,
    countUniqueUsers,
    getEventValue
};
