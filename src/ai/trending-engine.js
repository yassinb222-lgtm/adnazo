/**
 * AI Trending Engine (Phase 14.3)
 *
 * Calculates daily, weekly, category, and country trends from
 * ad views, clicks, favorites, and recommendation events.
 */
const pool = require('../../db');
const { db } = require('../../db');
const { getTrendingAds } = require('../discovery-utils');

const PERIODS = {
    DAILY: 'daily',
    WEEKLY: 'weekly'
};

function ensureSchema() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS ai_trending_snapshots (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            snapshot_type TEXT NOT NULL,
            dimension TEXT,
            dimension_value TEXT,
            ad_id INTEGER NOT NULL,
            score REAL NOT NULL DEFAULT 0,
            period_start DATETIME,
            period_end DATETIME,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_ai_trending_type ON ai_trending_snapshots(snapshot_type);
        CREATE INDEX IF NOT EXISTS idx_ai_trending_dimension ON ai_trending_snapshots(dimension, dimension_value);
    `);
}

ensureSchema();

function periodToHours(period) {
    return period === PERIODS.WEEKLY ? 168 : 24;
}

function timeDecayWeight(hoursAgo, halfLife = 24) {
    return Math.exp(-0.693 * hoursAgo / halfLife);
}

async function fetchEngagementEvents(sinceHours) {
    const since = new Date(Date.now() - sinceHours * 3600000).toISOString();

    const views = await pool.query(
        `SELECT av.ad_id, av.created_at, a.category, a.country
         FROM ad_views av
         JOIN ads a ON a.id = av.ad_id
         WHERE av.created_at >= $1 AND a.status = 'active'
           AND (a.is_archived IS NULL OR a.is_archived = false)`,
        [since]
    );

    const clicks = await pool.query(
        `SELECT ac.ad_id, ac.created_at, a.category, a.country
         FROM ad_clicks ac
         JOIN ads a ON a.id = ac.ad_id
         WHERE ac.created_at >= $1 AND a.status = 'active'
           AND (a.is_archived IS NULL OR a.is_archived = false)`,
        [since]
    );

    let events = [];
    try {
        const recEvents = await pool.query(
            `SELECT item_id AS ad_id, created_at, category, country, event_type
             FROM ai_recommendation_events
             WHERE item_type = 'ad' AND created_at >= $1`,
            [since]
        );
        events = recEvents.rows;
    } catch (_) {}

    return { views: views.rows, clicks: clicks.rows, events };
}

function scoreEngagement(engagement, period) {
    const halfLife = period === PERIODS.WEEKLY ? 72 : 12;
    const now = Date.now();
    const adScores = {};

    function addScore(adId, weight, createdAt, meta = {}) {
        if (!adId) return;
        const hoursAgo = (now - new Date(createdAt).getTime()) / 3600000;
        const decayed = weight * timeDecayWeight(hoursAgo, halfLife);
        if (!adScores[adId]) {
            adScores[adId] = { adId, score: 0, category: meta.category, country: meta.country };
        }
        adScores[adId].score += decayed;
        if (meta.category) adScores[adId].category = meta.category;
        if (meta.country) adScores[adId].country = meta.country;
    }

    for (const v of engagement.views) {
        addScore(v.ad_id, 1, v.created_at, { category: v.category, country: v.country });
    }
    for (const c of engagement.clicks) {
        addScore(c.ad_id, 3, c.created_at, { category: c.category, country: c.country });
    }
    for (const e of engagement.events) {
        const weight = e.event_type === 'ad_click' ? 3 : e.event_type === 'favorite' ? 4 : 1;
        addScore(e.ad_id, weight, e.created_at, { category: e.category, country: e.country });
    }

    return Object.values(adScores).sort((a, b) => b.score - a.score);
}

async function getTrendingAdIds(period = PERIODS.DAILY, limit = 20) {
    const hours = periodToHours(period);
    const engagement = await fetchEngagementEvents(hours);
    return scoreEngagement(engagement, period).slice(0, limit);
}

async function getTrendingAdsFull(period = PERIODS.DAILY, limit = 20) {
    const scored = await getTrendingAdIds(period, limit);
    if (scored.length === 0) {
        const fallback = await pool.query(
            `SELECT * FROM ads WHERE status = 'active'
             AND (is_archived IS NULL OR is_archived = false)
             ORDER BY views DESC, favorites DESC LIMIT $1`,
            [limit]
        );
        return fallback.rows;
    }

    const adIds = scored.map((s) => s.adId);
    const placeholders = adIds.map((_, i) => `$${i + 1}`).join(',');
    const result = await pool.query(
        `SELECT * FROM ads WHERE id IN (${placeholders}) AND status = 'active'`,
        adIds
    );

    const adMap = new Map(result.rows.map((a) => [a.id, a]));
    return scored
        .map((s) => {
            const ad = adMap.get(s.adId);
            if (ad) return { ...ad, trendScore: Math.round(s.score * 100) / 100 };
            return null;
        })
        .filter(Boolean)
        .slice(0, limit);
}

async function getCategoryTrends(period = PERIODS.DAILY, limit = 10) {
    const hours = periodToHours(period);
    const engagement = await fetchEngagementEvents(hours);
    const scored = scoreEngagement(engagement, period);

    const categoryMap = {};
    for (const entry of scored) {
        if (!entry.category) continue;
        const cat = entry.category.toLowerCase();
        categoryMap[cat] = (categoryMap[cat] || 0) + entry.score;
    }

    return Object.entries(categoryMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([category, score]) => ({
            category,
            score: Math.round(score * 100) / 100,
            period
        }));
}

async function getCountryTrends(period = PERIODS.DAILY, limit = 10) {
    const hours = periodToHours(period);
    const engagement = await fetchEngagementEvents(hours);
    const scored = scoreEngagement(engagement, period);

    const countryMap = {};
    for (const entry of scored) {
        if (!entry.country) continue;
        const c = entry.country.toLowerCase();
        countryMap[c] = (countryMap[c] || 0) + entry.score;
    }

    return Object.entries(countryMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([country, score]) => ({
            country,
            score: Math.round(score * 100) / 100,
            period
        }));
}

async function getCategoryTrendingAds(category, period = PERIODS.DAILY, limit = 10) {
    const all = await getTrendingAdsFull(period, limit * 3);
    return all
        .filter((ad) => ad.category && ad.category.toLowerCase() === category.toLowerCase())
        .slice(0, limit);
}

async function getCountryTrendingAds(country, period = PERIODS.DAILY, limit = 10) {
    const all = await getTrendingAdsFull(period, limit * 3);
    return all
        .filter((ad) => ad.country && ad.country.toLowerCase() === country.toLowerCase())
        .slice(0, limit);
}

async function saveSnapshot(snapshotType, scored, dimension = null, dimensionValue = null) {
    const periodEnd = new Date().toISOString();
    const periodStart = new Date(Date.now() - 86400000).toISOString();

    try {
        const insert = db.prepare(`
            INSERT INTO ai_trending_snapshots
                (snapshot_type, dimension, dimension_value, ad_id, score, period_start, period_end)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        const transaction = db.transaction((items) => {
            for (const item of items) {
                insert.run(
                    snapshotType, dimension, dimensionValue,
                    item.adId, item.score, periodStart, periodEnd
                );
            }
        });
        transaction(scored.slice(0, 50));
    } catch (_) {}
}

async function computeAllTrends() {
    const daily = await getTrendingAdIds(PERIODS.DAILY, 50);
    const weekly = await getTrendingAdIds(PERIODS.WEEKLY, 50);
    await saveSnapshot(PERIODS.DAILY, daily);
    await saveSnapshot(PERIODS.WEEKLY, weekly);
    return { daily: daily.length, weekly: weekly.length };
}

module.exports = {
    PERIODS,
    ensureSchema,
    periodToHours,
    timeDecayWeight,
    scoreEngagement,
    getTrendingAdIds,
    getTrendingAdsFull,
    getCategoryTrends,
    getCountryTrends,
    getCategoryTrendingAds,
    getCountryTrendingAds,
    computeAllTrends,
    saveSnapshot,
    getTrendingAds
};
