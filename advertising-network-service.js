const { db } = require("./db");

// ===== Campaigns =====

function createCampaign(advertiserId, name, campaignType, budget, dailyBudget) {
    return db.prepare(`
        INSERT INTO campaigns
        (
            advertiser_id,
            name,
            campaign_type,
            budget,
            daily_budget,
            spent,
            status
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?,
            ?,
            0,
            'active'
        )
    `).run(advertiserId, name, campaignType || 'cpc', budget || 0, dailyBudget || 0);
}

function getCampaigns(advertiserId) {
    if (advertiserId) {
        return db.prepare(`
            SELECT * FROM campaigns
            WHERE advertiser_id = ?
            ORDER BY created_at DESC
        `).all(advertiserId);
    }
    return db.prepare(`
        SELECT * FROM campaigns
        ORDER BY created_at DESC
    `).all();
}

function getCampaign(campaignId) {
    return db.prepare(`
        SELECT * FROM campaigns WHERE id = ?
    `).get(campaignId);
}

function updateCampaign(campaignId, data) {
    return db.prepare(`
        UPDATE campaigns
        SET name = ?,
            campaign_type = ?,
            budget = ?,
            daily_budget = ?
        WHERE id = ?
    `).run(
        data.name,
        data.campaign_type,
        data.budget || 0,
        data.daily_budget || 0,
        campaignId
    );
}

function deleteCampaign(campaignId) {
    return db.prepare(`
        DELETE FROM campaigns WHERE id = ?
    `).run(campaignId);
}

function pauseCampaign(campaignId) {
    return db.prepare(`
        UPDATE campaigns SET status = 'paused' WHERE id = ?
    `).run(campaignId);
}

function resumeCampaign(campaignId) {
    return db.prepare(`
        UPDATE campaigns SET status = 'active' WHERE id = ?
    `).run(campaignId);
}

// ===== Campaign Ads =====

function addCampaignAd(campaignId, adId) {
    return db.prepare(`
        INSERT INTO campaign_ads
        (
            campaign_id,
            ad_id
        )
        VALUES
        (
            ?,
            ?
        )
    `).run(campaignId, adId);
}

function getCampaignAds(campaignId) {
    return db.prepare(`
        SELECT ca.*, a.title, a.image_url, a.price
        FROM campaign_ads ca
        JOIN ads a ON a.id = ca.ad_id
        WHERE ca.campaign_id = ?
        ORDER BY ca.created_at DESC
    `).all(campaignId);
}

// ===== Sponsored Ads =====

function createSponsoredAd(adId, campaignId, placement, category) {
    return db.prepare(`
        INSERT INTO sponsored_ads
        (
            ad_id,
            campaign_id,
            placement,
            category,
            is_active
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?,
            1
        )
    `).run(adId, campaignId, placement || 'homepage', category || null);
}

function getSponsoredAds(placement, category) {
    if (category) {
        return db.prepare(`
            SELECT sa.*, a.title, a.image_url, a.price
            FROM sponsored_ads sa
            JOIN ads a ON a.id = sa.ad_id
            WHERE sa.is_active = 1 AND sa.placement = ? AND sa.category = ?
            ORDER BY sa.created_at DESC
        `).all(placement || 'homepage', category);
    }
    return db.prepare(`
        SELECT sa.*, a.title, a.image_url, a.price
        FROM sponsored_ads sa
        JOIN ads a ON a.id = sa.ad_id
        WHERE sa.is_active = 1 AND sa.placement = ?
        ORDER BY sa.created_at DESC
    `).all(placement || 'homepage');
}

// ===== Premium Ads =====

function createPremiumAd(adId, campaignId, premiumLevel) {
    return db.prepare(`
        INSERT INTO premium_ads
        (
            ad_id,
            campaign_id,
            premium_level,
            is_active
        )
        VALUES
        (
            ?,
            ?,
            ?,
            1
        )
    `).run(adId, campaignId, premiumLevel || 1);
}

function getPremiumAds() {
    return db.prepare(`
        SELECT pa.*, a.title, a.image_url, a.price
        FROM premium_ads pa
        JOIN ads a ON a.id = pa.ad_id
        WHERE pa.is_active = 1
        ORDER BY pa.premium_level DESC, pa.created_at DESC
    `).all();
}

// ===== Ad Performance =====

function recordImpression(adId, campaignId, userId) {
    return db.prepare(`
        INSERT INTO ad_impressions
        (ad_id, campaign_id, user_id)
        VALUES (?, ?, ?)
    `).run(
        adId,
        campaignId,
        userId
    );
}

function trackImpression(campaignId, adId, userId) {
    db.prepare(`
        INSERT INTO ad_impressions
        (
            ad_id,
            campaign_id,
            user_id
        )
        VALUES
        (
            ?,
            ?,
            ?
        )
    `).run(adId, campaignId, userId || null);

    db.prepare(`
        INSERT INTO ad_performance
        (
            campaign_id,
            ad_id,
            impressions,
            clicks,
            conversions,
            cost,
            date
        )
        VALUES
        (
            ?,
            ?,
            1,
            0,
            0,
            0,
            date('now')
        )
    `).run(campaignId, adId);

    const campaign = getCampaign(campaignId);
    if (campaign && campaign.campaign_type === 'cpm') {
        const cpmCost = (campaign.budget || 0) / 1000;
        db.prepare(`
            UPDATE campaigns SET spent = spent + ? WHERE id = ?
        `).run(cpmCost, campaignId);
    }
}

function recordClick(adId, campaignId, userId, cost) {
    return db.prepare(`
        INSERT INTO ad_clicks
        (ad_id, campaign_id, user_id, cost)
        VALUES (?, ?, ?, ?)
    `).run(
        adId,
        campaignId,
        userId,
        cost
    );
}

function trackClick(campaignId, adId, userId) {
    const campaign = getCampaign(campaignId);
    const cpcCost = campaign && campaign.campaign_type === 'cpc' ? (campaign.daily_budget || 0) / 100 : 0;

    db.prepare(`
        INSERT INTO ad_clicks
        (
            ad_id,
            campaign_id,
            user_id,
            cost
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?
        )
    `).run(adId, campaignId, userId || null, cpcCost);

    db.prepare(`
        INSERT INTO ad_performance
        (
            campaign_id,
            ad_id,
            impressions,
            clicks,
            conversions,
            cost,
            date
        )
        VALUES
        (
            ?,
            ?,
            0,
            1,
            0,
            0,
            date('now')
        )
    `).run(campaignId, adId);

    if (campaign && campaign.campaign_type === 'cpc') {
        db.prepare(`
            UPDATE campaigns SET spent = spent + ? WHERE id = ?
        `).run(cpcCost, campaignId);
    }
}

function recordConversion(adId, campaignId, userId, type, value) {
    return db.prepare(`
        INSERT INTO ad_conversions
        (ad_id, campaign_id, user_id, conversion_type, conversion_value)
        VALUES (?, ?, ?, ?, ?)
    `).run(
        adId,
        campaignId,
        userId,
        type,
        value
    );
}

function trackConversion(campaignId, adId, conversionType, value, userId) {
    db.prepare(`
        INSERT INTO ad_conversions
        (
            ad_id,
            campaign_id,
            user_id,
            conversion_type,
            conversion_value
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?,
            ?
        )
    `).run(adId, campaignId, userId || null, conversionType || 'lead', value || 0);

    db.prepare(`
        INSERT INTO ad_performance
        (
            campaign_id,
            ad_id,
            impressions,
            clicks,
            conversions,
            conversion_type,
            cost,
            date
        )
        VALUES
        (
            ?,
            ?,
            0,
            0,
            1,
            ?,
            0,
            date('now')
        )
    `).run(campaignId, adId, conversionType || 'lead');
}

// ===== Campaign Stats =====

function getCampaignStats(campaignId) {
    const campaign = getCampaign(campaignId);
    if (!campaign) return null;

    const stats = db.prepare(`
        SELECT
            COALESCE(SUM(impressions), 0) AS impressions,
            COALESCE(SUM(clicks), 0) AS clicks,
            COALESCE(SUM(conversions), 0) AS conversions,
            COALESCE(SUM(cost), 0) AS cost
        FROM ad_performance
        WHERE campaign_id = ?
    `).get(campaignId);

    const impressions = Number(stats.impressions || 0);
    const clicks = Number(stats.clicks || 0);
    const conversions = Number(stats.conversions || 0);
    const cost = Number(stats.cost || 0);

    const ctr = impressions > 0 ? (clicks / impressions) * 100 : 0;
    const cpc = clicks > 0 ? cost / clicks : 0;
    const cpm = impressions > 0 ? (cost / impressions) * 1000 : 0;

    const remainingBudget = (campaign.budget || 0) - (campaign.spent || 0);

    return {
        campaign,
        impressions,
        clicks,
        conversions,
        ctr: Number(ctr.toFixed(2)),
        cpc: Number(cpc.toFixed(2)),
        cpm: Number(cpm.toFixed(2)),
        cost,
        budget: campaign.budget,
        daily_budget: campaign.daily_budget,
        spent: campaign.spent,
        remaining_budget: Number(remainingBudget.toFixed(2))
    };
}

// ===== Admin Revenue =====

function getAdminAdRevenue() {
    const totalSpend = db.prepare(`
        SELECT COALESCE(SUM(spent), 0) AS total
        FROM campaigns
    `).get();

    const activeCampaigns = db.prepare(`
        SELECT COUNT(*) AS count FROM campaigns WHERE status = 'active'
    `).get();

    const totalImpressions = db.prepare(`
        SELECT COALESCE(SUM(impressions), 0) AS total FROM ad_performance
    `).get();

    const totalClicks = db.prepare(`
        SELECT COALESCE(SUM(clicks), 0) AS total FROM ad_performance
    `).get();

    const totalConversions = db.prepare(`
        SELECT COALESCE(SUM(conversions), 0) AS total FROM ad_performance
    `).get();

    return {
        advertiser_spend: totalSpend.total,
        platform_revenue: totalSpend.total,
        active_campaigns: activeCampaigns.count,
        total_impressions: totalImpressions.total,
        total_clicks: totalClicks.total,
        total_conversions: totalConversions.total
    };
}

module.exports = {
    createCampaign,
    getCampaigns,
    getCampaign,
    updateCampaign,
    deleteCampaign,
    pauseCampaign,
    resumeCampaign,
    addCampaignAd,
    getCampaignAds,
    createSponsoredAd,
    getSponsoredAds,
    createPremiumAd,
    getPremiumAds,
    recordImpression,
    recordClick,
    recordConversion,
    trackImpression,
    trackClick,
    trackConversion,
    getCampaignStats,
    getAdminAdRevenue
};