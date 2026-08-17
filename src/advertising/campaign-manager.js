/**
 * Advertising Campaign Manager (Phase 15.4)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../revenue/revenue-platform-schema');
const sponsoredEngine = require('./sponsored-ads-engine');

ensureSchema();

function createCampaign(ownerId, data) {
    return sponsoredEngine.createSponsoredCampaign(ownerId, data);
}

function pauseCampaign(campaignId, ownerId) {
    return updateStatus(campaignId, ownerId, 'paused');
}

function resumeCampaign(campaignId, ownerId) {
    return updateStatus(campaignId, ownerId, 'active');
}

function endCampaign(campaignId, ownerId) {
    return updateStatus(campaignId, ownerId, 'ended');
}

function updateStatus(campaignId, ownerId, status) {
    const c = sponsoredEngine.getCampaign(campaignId);
    if (!c) throw new Error('Campaign not found');
    if (c.owner_id !== ownerId) throw new Error('Forbidden');
    db.prepare(`
        UPDATE ad_campaigns SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(status, campaignId);
    return sponsoredEngine.getCampaign(campaignId);
}

function allocateBudget(campaignId, ownerId, amount) {
    const c = sponsoredEngine.getCampaign(campaignId);
    if (!c || c.owner_id !== ownerId) throw new Error('Forbidden');
    db.prepare(`
        UPDATE ad_campaigns SET budget_total = budget_total + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(amount, campaignId);
    return sponsoredEngine.getCampaign(campaignId);
}

function updateTargeting(campaignId, ownerId, targeting) {
    const c = sponsoredEngine.getCampaign(campaignId);
    if (!c || c.owner_id !== ownerId) throw new Error('Forbidden');
    db.prepare(`
        UPDATE ad_campaigns SET
            target_categories = COALESCE(?, target_categories),
            target_geo = COALESCE(?, target_geo),
            target_devices = COALESCE(?, target_devices),
            target_audience = COALESCE(?, target_audience),
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(
        targeting.categories ? JSON.stringify(targeting.categories) : null,
        targeting.geo ? JSON.stringify(targeting.geo) : null,
        targeting.devices ? JSON.stringify(targeting.devices) : null,
        targeting.audience ? JSON.stringify(targeting.audience) : null,
        campaignId
    );
    return sponsoredEngine.getCampaign(campaignId);
}

function listCampaigns(ownerId, { status = null, limit = 50 } = {}) {
    let query = 'SELECT * FROM ad_campaigns WHERE owner_id = ? AND deleted_at IS NULL';
    const params = [ownerId];
    if (status) { query += ' AND status = ?'; params.push(status); }
    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);
    return db.prepare(query).all(...params).map(c => sponsoredEngine.getCampaign(c.id));
}

function matchesTargeting(campaign, context = {}) {
    if (campaign.target_categories) {
        const cats = JSON.parse(campaign.target_categories);
        if (context.category && !cats.includes(context.category)) return false;
    }
    if (campaign.target_geo) {
        const geo = JSON.parse(campaign.target_geo);
        if (context.country && geo.countries && !geo.countries.includes(context.country)) return false;
        if (context.city && geo.cities && !geo.cities.includes(context.city)) return false;
    }
    if (campaign.target_devices) {
        const devices = JSON.parse(campaign.target_devices);
        if (context.device && !devices.includes(context.device)) return false;
    }
    return true;
}

module.exports = {
    createCampaign, pauseCampaign, resumeCampaign, endCampaign,
    allocateBudget, updateTargeting, listCampaigns, matchesTargeting
};
