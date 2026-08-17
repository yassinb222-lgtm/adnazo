/**
 * Sponsored Ads Engine (Phase 15.4)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../revenue/revenue-platform-schema');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const PLACEMENT_TYPES = ['search', 'category', 'homepage', 'sponsored_listing'];
const PRICING_MODELS = { cpc: 'CPC', cpm: 'CPM' };

function todayKey() {
    return new Date().toISOString().slice(0, 10);
}

function sqlNow() {
    return new Date().toISOString().slice(0, 19).replace('T', ' ');
}

function normalizeDateTime(value) {
    if (!value) return null;
    if (typeof value === 'string' && value.includes('T')) {
        return value.slice(0, 19).replace('T', ' ');
    }
    return value;
}

function resetDailySpendIfNeeded(campaign) {
    const today = todayKey();
    const lastUpdate = campaign.updated_at ? campaign.updated_at.slice(0, 10) : today;
    if (lastUpdate !== today && campaign.daily_spent > 0) {
        db.prepare('UPDATE ad_campaigns SET daily_spent = 0, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(campaign.id);
        campaign.daily_spent = 0;
    }
    return campaign;
}

function createSponsoredCampaign(ownerId, data) {
    const result = db.prepare(`
        INSERT INTO ad_campaigns (owner_id, store_id, ad_id, name, campaign_type, pricing_model,
            budget_total, daily_limit, bid_amount, target_categories, target_geo, target_devices,
            target_audience, starts_at, ends_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(
        ownerId, data.store_id || null, data.ad_id || null, data.name,
        data.campaign_type || 'sponsored', data.pricing_model || 'cpc',
        data.budget_total || 100, data.daily_limit || 20, data.bid_amount || 0.5,
        data.target_categories ? JSON.stringify(data.target_categories) : null,
        data.target_geo ? JSON.stringify(data.target_geo) : null,
        data.target_devices ? JSON.stringify(data.target_devices) : null,
        data.target_audience ? JSON.stringify(data.target_audience) : null,
        normalizeDateTime(data.starts_at) || sqlNow(),
        normalizeDateTime(data.ends_at)
    );
    const campaignId = result.lastInsertRowid;
    if (data.placement_type) {
        createPlacement(campaignId, data.placement_type, data.entity_id, data.boost_score);
    }
    eventTracker.trackCampaignCreated(campaignId, ownerId, { name: data.name });
    return getCampaign(campaignId);
}

function createPlacement(campaignId, placementType, entityId = null, boostScore = 2.0) {
    if (!PLACEMENT_TYPES.includes(placementType) && placementType !== 'sponsored_listing') {
        throw new Error(`Invalid placement type: ${placementType}`);
    }
    const result = db.prepare(`
        INSERT INTO sponsored_placements (campaign_id, placement_type, entity_id, boost_score)
        VALUES (?, ?, ?, ?)
    `).run(campaignId, placementType, entityId, boostScore);
    return db.prepare('SELECT * FROM sponsored_placements WHERE id = ?').get(result.lastInsertRowid);
}

function getCampaign(id) {
    const c = db.prepare('SELECT * FROM ad_campaigns WHERE id = ? AND deleted_at IS NULL').get(id);
    if (!c) return null;
    const placements = db.prepare(`
        SELECT * FROM sponsored_placements WHERE campaign_id = ? AND deleted_at IS NULL AND is_active = 1
    `).all(id);
    return { ...c, placements };
}

function getActiveCampaigns(placementType = null) {
    let query = `
        SELECT c.* FROM ad_campaigns c
        WHERE (c.deleted_at IS NULL OR c.deleted_at = '')
          AND c.status = 'active'
          AND (c.ends_at IS NULL OR c.ends_at = '' OR datetime(c.ends_at) > datetime('now'))
          AND (c.starts_at IS NULL OR c.starts_at = '' OR datetime(c.starts_at) <= datetime('now'))
          AND (COALESCE(c.budget_total, 0) = 0 OR COALESCE(c.budget_spent, 0) < c.budget_total)
    `;
    const rows = db.prepare(query).all();
    return rows.filter(c => {
        resetDailySpendIfNeeded(c);
        return c.daily_limit <= 0 || c.daily_spent < c.daily_limit;
    }).map(c => {
        const full = getCampaign(c.id);
        if (placementType && !full.placements.some(p => p.placement_type === placementType)) return null;
        return full;
    }).filter(Boolean);
}

function recordImpression(campaignId) {
    const c = getCampaign(campaignId);
    if (!c) return null;
    resetDailySpendIfNeeded(c);
    let cost = 0;
    if (c.pricing_model === 'cpm') {
        cost = c.bid_amount / 1000;
        if (!checkBudget(c, cost)) return { ok: false, reason: 'budget_exceeded' };
    }
    db.prepare(`
        UPDATE ad_campaigns SET impressions = impressions + 1,
            budget_spent = budget_spent + ?, daily_spent = daily_spent + ?,
            updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(cost, cost, campaignId);
    recordDailyMetric(campaignId, { impressions: 1, spend: cost });
    eventTracker.trackCampaignImpression(campaignId, c.owner_id);
    return { ok: true, cost };
}

function recordClick(campaignId) {
    const c = getCampaign(campaignId);
    if (!c) return null;
    resetDailySpendIfNeeded(c);
    let cost = c.pricing_model === 'cpc' ? c.bid_amount : 0;
    if (cost && !checkBudget(c, cost)) return { ok: false, reason: 'budget_exceeded' };
    db.prepare(`
        UPDATE ad_campaigns SET clicks = clicks + 1,
            budget_spent = budget_spent + ?, daily_spent = daily_spent + ?,
            updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(cost, cost, campaignId);
    recordDailyMetric(campaignId, { clicks: 1, spend: cost });
    eventTracker.trackCampaignClick(campaignId, c.owner_id);
    return { ok: true, cost };
}

function checkBudget(campaign, additionalCost) {
    if (campaign.budget_spent + additionalCost > campaign.budget_total) return false;
    if (campaign.daily_limit > 0 && campaign.daily_spent + additionalCost > campaign.daily_limit) return false;
    return true;
}

function recordDailyMetric(campaignId, { impressions = 0, clicks = 0, conversions = 0, spend = 0, revenue = 0 }) {
    const date = todayKey();
    db.prepare(`
        INSERT INTO campaign_performance (campaign_id, metric_date, impressions, clicks, conversions, spend, revenue)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(campaign_id, metric_date) DO UPDATE SET
            impressions = impressions + ?, clicks = clicks + ?,
            conversions = conversions + ?, spend = spend + ?, revenue = revenue + ?
    `).run(campaignId, date, impressions, clicks, conversions, spend, revenue,
        impressions, clicks, conversions, spend, revenue);
}

function getPerformance(campaignId) {
    return db.prepare(`
        SELECT * FROM campaign_performance WHERE campaign_id = ? ORDER BY metric_date DESC
    `).all(campaignId);
}

module.exports = {
    PLACEMENT_TYPES, PRICING_MODELS,
    createSponsoredCampaign, createPlacement, getCampaign, getActiveCampaigns,
    recordImpression, recordClick, recordDailyMetric, getPerformance, checkBudget
};
