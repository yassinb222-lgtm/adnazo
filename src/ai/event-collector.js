/**
 * AI Recommendation Event Collector (Phase 14.3)
 *
 * Asynchronous, low-latency, failure-tolerant event tracking for the
 * recommendation pipeline. Events are queued in memory and flushed in
 * batches to ai_recommendation_events. Mirrors to existing analytics
 * tables where applicable for backward compatibility.
 */
const { db } = require('../../db');
const crypto = require('crypto');

const EVENT_TYPES = {
    AD_VIEW: 'ad_view',
    AD_CLICK: 'ad_click',
    SEARCH: 'search',
    FAVORITE: 'favorite',
    PURCHASE: 'purchase',
    CATEGORY: 'category_interaction',
    SESSION: 'session'
};

const FLUSH_INTERVAL_MS = 500;
const MAX_BATCH_SIZE = 100;
const MAX_QUEUE_SIZE = 5000;

let queue = [];
let flushTimer = null;
let stats = { collected: 0, flushed: 0, dropped: 0, errors: 0 };

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ai_recommendation_events (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER,
            session_id TEXT,
            event_type TEXT NOT NULL,
            item_type TEXT,
            item_id INTEGER,
            category TEXT,
            country TEXT,
            language TEXT,
            context TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_ai_rec_events_user_id ON ai_recommendation_events(user_id);
        CREATE INDEX IF NOT EXISTS idx_ai_rec_events_event_type ON ai_recommendation_events(event_type);
        CREATE INDEX IF NOT EXISTS idx_ai_rec_events_item ON ai_recommendation_events(item_type, item_id);
        CREATE INDEX IF NOT EXISTS idx_ai_rec_events_created_at ON ai_recommendation_events(created_at);
    `);
}

ensureSchema();

function generateSessionId() {
    return crypto.randomBytes(16).toString('hex');
}

function normalizeEvent(event) {
    return {
        user_id: event.userId ?? event.user_id ?? null,
        session_id: event.sessionId ?? event.session_id ?? null,
        event_type: event.eventType ?? event.event_type,
        item_type: event.itemType ?? event.item_type ?? null,
        item_id: event.itemId ?? event.item_id ?? null,
        category: event.category ?? null,
        country: event.country ?? null,
        language: event.language ?? null,
        context: event.context ? JSON.stringify(event.context) : null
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
        INSERT INTO ai_recommendation_events
            (user_id, session_id, event_type, item_type, item_id, category, country, language, context)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const mirrorAdView = db.prepare('INSERT INTO ad_views (ad_id, user_id) VALUES (?, ?)');
    const mirrorAdClick = db.prepare('INSERT INTO ad_clicks (ad_id, user_id) VALUES (?, ?)');
    const mirrorSearch = db.prepare(
        'INSERT INTO search_analytics (user_id, query, results_count) VALUES (?, ?, ?)'
    );

    const transaction = db.transaction((events) => {
        for (const evt of events) {
            insert.run(
                evt.user_id, evt.session_id, evt.event_type, evt.item_type,
                evt.item_id, evt.category, evt.country, evt.language, evt.context
            );

            try {
                if (evt.event_type === EVENT_TYPES.AD_VIEW && evt.item_id) {
                    mirrorAdView.run(evt.item_id, evt.user_id);
                } else if (evt.event_type === EVENT_TYPES.AD_CLICK && evt.item_id) {
                    mirrorAdClick.run(evt.item_id, evt.user_id);
                } else if (evt.event_type === EVENT_TYPES.SEARCH) {
                    const ctx = evt.context ? JSON.parse(evt.context) : {};
                    mirrorSearch.run(evt.user_id, ctx.query || '', ctx.resultsCount ?? 0);
                }
            } catch (_) {
                // Mirror failures are non-fatal
            }
        }
    });

    try {
        transaction(batch);
        stats.flushed += batch.length;
    } catch (err) {
        stats.errors++;
        // Re-queue failed batch at front if space allows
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

function trackAdView(adId, userId = null, context = {}) {
    track(EVENT_TYPES.AD_VIEW, {
        userId, itemType: 'ad', itemId: adId,
        category: context.category, country: context.country,
        language: context.language, sessionId: context.sessionId, context
    });
}

function trackAdClick(adId, userId = null, context = {}) {
    track(EVENT_TYPES.AD_CLICK, {
        userId, itemType: 'ad', itemId: adId,
        category: context.category, country: context.country,
        sessionId: context.sessionId, context
    });
}

function trackSearch(query, userId = null, context = {}) {
    track(EVENT_TYPES.SEARCH, {
        userId, itemType: 'search',
        category: context.category, country: context.country,
        language: context.language, sessionId: context.sessionId,
        context: { query, resultsCount: context.resultsCount ?? 0, ...context }
    });
}

function trackFavorite(itemId, userId, itemType = 'ad', context = {}) {
    track(EVENT_TYPES.FAVORITE, {
        userId, itemType, itemId,
        category: context.category, sessionId: context.sessionId, context
    });
}

function trackPurchase(orderId, userId, context = {}) {
    track(EVENT_TYPES.PURCHASE, {
        userId, itemType: 'order', itemId: orderId,
        country: context.country, sessionId: context.sessionId, context
    });
}

function trackCategoryInteraction(category, userId = null, context = {}) {
    track(EVENT_TYPES.CATEGORY, {
        userId, itemType: 'category', category,
        country: context.country, language: context.language,
        sessionId: context.sessionId, context
    });
}

function trackSession(userId = null, sessionId = null, context = {}) {
    track(EVENT_TYPES.SESSION, {
        userId, sessionId: sessionId || generateSessionId(), context
    });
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

module.exports = {
    EVENT_TYPES,
    ensureSchema,
    generateSessionId,
    track,
    trackAdView,
    trackAdClick,
    trackSearch,
    trackFavorite,
    trackPurchase,
    trackCategoryInteraction,
    trackSession,
    flush,
    getStats,
    resetStats,
    enqueue,
    flushQueue
};
