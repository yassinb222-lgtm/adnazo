// Campaign Service for Featured Ads & Sponsored Ads Engine
// Handles campaign management, CPC/CPM tracking, and performance analytics

const pool = require('./db');

// ===== Campaign Management =====

async function createCampaign({ advertiserId, adId, name, campaignType = 'cpc', budget, cpc = 0, cpm = 0, endDate }) {
    try {
        const result = await pool.query(
            `INSERT INTO campaigns 
             (advertiser_id, ad_id, name, campaign_type, budget, cpc, cpm, status, end_date)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)
             RETURNING *`,
            [advertiserId, adId, name, campaignType, budget, cpc, cpm, endDate || null]
        );
        return result.rows[0];
    } catch (err) {
        console.error('Create campaign error:', err.message);
        throw err;
    }
}

async function updateCampaign(campaignId, advertiserId, updates) {
    try {
        const { name, budget, cpc, cpm, end_date } = updates;
        const result = await pool.query(
            `UPDATE campaigns 
             SET name = COALESCE($1, name),
                 budget = COALESCE($2, budget),
                 cpc = COALESCE($3, cpc),
                 cpm = COALESCE($4, cpm),
                 end_date = COALESCE($5, end_date)
             WHERE id = $6 AND advertiser_id = $7
             RETURNING *`,
            [name, budget, cpc, cpm, end_date, campaignId, advertiserId]
        );
        if (result.rows.length === 0) {
            throw new Error('Campaign not found');
        }
        return result.rows[0];
    } catch (err) {
        console.error('Update campaign error:', err.message);
        throw err;
    }
}

async function pauseCampaign(campaignId, advertiserId) {
    try {
        const result = await pool.query(
            `UPDATE campaigns SET status = 'paused' WHERE id = $1 AND advertiser_id = $2 RETURNING *`,
            [campaignId, advertiserId]
        );
        if (result.rows.length === 0) {
            throw new Error('Campaign not found');
        }
        return result.rows[0];
    } catch (err) {
        console.error('Pause campaign error:', err.message);
        throw err;
    }
}

async function resumeCampaign(campaignId, advertiserId) {
    try {
        const result = await pool.query(
            `UPDATE campaigns SET status = 'active' WHERE id = $1 AND advertiser_id = $2 RETURNING *`,
            [campaignId, advertiserId]
        );
        if (result.rows.length === 0) {
            throw new Error('Campaign not found');
        }
        return result.rows[0];
    } catch (err) {
        console.error('Resume campaign error:', err.message);
        throw err;
    }
}

async function endCampaign(campaignId, advertiserId) {
    try {
        const result = await pool.query(
            `UPDATE campaigns SET status = 'ended', end_date = CURRENT_TIMESTAMP WHERE id = $1 AND advertiser_id = $2 RETURNING *`,
            [campaignId, advertiserId]
        );
        if (result.rows.length === 0) {
            throw new Error('Campaign not found');
        }
        return result.rows[0];
    } catch (err) {
        console.error('End campaign error:', err.message);
        throw err;
    }
}

async function getCampaigns(advertiserId = null, status = null) {
    try {
        let query = `
            SELECT c.*, a.title as ad_title, a.image_url, a.category
            FROM campaigns c
            LEFT JOIN ads a ON a.id = c.ad_id
        `;
        const params = [];
        const conditions = [];

        if (advertiserId) {
            conditions.push(`c.advertiser_id = $${params.length + 1}`);
            params.push(advertiserId);
        }
        if (status) {
            conditions.push(`c.status = $${params.length + 1}`);
            params.push(status);
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        query += ' ORDER BY c.created_at DESC';
        const result = await pool.query(query, params);
        return result.rows;
    } catch (err) {
        console.error('Get campaigns error:', err.message);
        throw err;
    }
}

// ===== CPC/CPM Tracking =====

async function trackImpression(campaignId) {
    try {
        const campaign = await pool.query("SELECT * FROM campaigns WHERE id = $1", [campaignId]);
        if (campaign.rows.length === 0) return null;
        
        const c = campaign.rows[0];
        if (c.status !== 'active') return null;
        
        // Check budget
        if (c.spent >= c.budget) {
            await pool.query("UPDATE campaigns SET status = 'ended' WHERE id = $1", [campaignId]);
            return null;
        }
        
        // Update impressions
        await pool.query(
            "UPDATE campaigns SET impressions = impressions + 1 WHERE id = $1",
            [campaignId]
        );
        
        // Record analytics
        const today = new Date().toISOString().split('T')[0];
        await pool.query(
            `INSERT INTO campaign_analytics (campaign_id, impressions, clicks, cost, date)
             VALUES ($1, 1, 0, 0, $2)
             ON CONFLICT(campaign_id, date) DO UPDATE SET impressions = impressions + 1`,
            [campaignId, today]
        );
        
        return { success: true, campaignId };
    } catch (err) {
        console.error('Track impression error:', err.message);
        return null;
    }
}

async function trackClick(campaignId) {
    try {
        const campaign = await pool.query("SELECT * FROM campaigns WHERE id = $1", [campaignId]);
        if (campaign.rows.length === 0) return null;
        
        const c = campaign.rows[0];
        if (c.status !== 'active') return null;
        
        // Calculate cost
        const cost = c.campaign_type === 'cpc' ? (c.cpc || 0) : 0;
        
        // Check budget
        if (c.spent + cost > c.budget) {
            await pool.query("UPDATE campaigns SET status = 'ended' WHERE id = $1", [campaignId]);
            return null;
        }
        
        // Update campaign
        await pool.query(
            "UPDATE campaigns SET clicks = clicks + 1, spent = spent + $1 WHERE id = $2",
            [cost, campaignId]
        );
        
        // Record analytics
        const today = new Date().toISOString().split('T')[0];
        await pool.query(
            `INSERT INTO campaign_analytics (campaign_id, impressions, clicks, cost, date)
             VALUES ($1, 0, 1, $2, $3)
             ON CONFLICT(campaign_id, date) DO UPDATE SET clicks = clicks + 1, cost = cost + $2`,
            [campaignId, cost, today]
        );
        
        return { success: true, campaignId, cost };
    } catch (err) {
        console.error('Track click error:', err.message);
        return null;
    }
}

// ===== Message Status =====

function markMessageSeen(messageId) {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`
UPDATE chat_messages
SET status='seen'
WHERE id=?
`).run(messageId);
}

// ===== Notification Creation =====

function createNotification(userId, type, title, message) {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`
INSERT INTO notifications
(
user_id,
type,
title,
message
)

VALUES
(
?,
?,
?,
?
)

`).run(
    userId,
    type,
    title,
    message
);
}

// ===== Unread Notifications Count =====

function unreadNotifications(userId) {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`
SELECT COUNT(*)
AS total

FROM notifications

WHERE user_id=?
AND is_read=0

`).get(userId);
}

// ===== Search Score Calculation =====

function calculateSearchScore(item) {
    let score = 0;
    score += item.views * 0.2;
    score += item.clicks * 0.3;
    score += item.trust_score * 0.5;
    return score;
}

// ===== Trending Keywords =====

function getTrendingKeywords() {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`

SELECT
keyword,
search_count

FROM trending_searches

ORDER BY search_count DESC

LIMIT 20

`).all();
}

// ===== Save Search =====

function saveSearch(userId, query) {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`

INSERT INTO saved_searches
(
user_id,
query
)

VALUES
(
?,
?
)

`).run(userId, query);
}

// ===== Log Search =====

function logSearch(userId, query, resultsCount) {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`

INSERT INTO search_analytics
(
user_id,
query,
results_count
)

VALUES
(
?,
?,
?
)

`).run(
    userId,
    query,
    resultsCount
);
}

// ===== Personalized Feed =====

function getPersonalizedFeed(userId) {
    const path = require('path');
    const db = require('better-sqlite3')(path.join(__dirname, 'adsmarket.db'));
    return db.prepare(`

SELECT *

FROM ads

ORDER BY
views DESC,
clicks DESC

LIMIT 50

`).all();
}

// ===== CTR Calculation =====

function calculateCTR(clicks, impressions) {
    if (impressions === 0) return 0;
    return ((clicks / impressions) * 100).toFixed(2);
}

// ===== CPM Calculation =====

function calculateCPM(spent, impressions) {
    if (impressions === 0) return 0;
    return ((spent / impressions) * 1000).toFixed(2);
}

// ===== CPC Calculation =====

function calculateCPC(spent, clicks) {
    if (clicks === 0) return 0;
    return (spent / clicks).toFixed(2);
}

// ===== Simple Ad Priority Score =====

function calculateAdPriority(ad) {
    let score = 0;
    if (ad.is_featured) score += 100;
    if (ad.is_sponsored) score += 80;
    score += ad.views * 0.05;
    score += ad.clicks * 0.10;
    return score;
}

// ===== Ad Priority Score =====

async function getAdPriorityScore(adId) {
    try {
        const ad = await pool.query("SELECT * FROM ads WHERE id = $1", [adId]);
        if (ad.rows.length === 0) return 0;
        
        const a = ad.rows[0];
        let score = 0;
        
        // Subscription plan bonus
        const sub = await pool.query(
            `SELECT sp.name FROM subscriptions s
             JOIN subscription_plans sp ON sp.id = s.plan_id
             WHERE s.user_id = $1 AND s.status = 'active'
             ORDER BY s.id DESC LIMIT 1`,
            [a.advertiser_id]
        );
        if (sub.rows.length > 0) {
            const planName = sub.rows[0].name;
            if (planName === 'Enterprise') score += 40;
            else if (planName === 'Professional') score += 30;
            else if (planName === 'Starter') score += 20;
            else score += 10;
        }
        
        // Featured status
        if (a.is_featured) score += 25;
        
        // Sponsored status
        const sponsored = await pool.query(
            `SELECT * FROM campaigns WHERE ad_id = $1 AND status = 'active'`,
            [adId]
        );
        if (sponsored.rows.length > 0) score += 20;
        
        // Views
        score += Math.min(10, Math.floor((a.views || 0) / 100));
        
        // Clicks
        score += Math.min(5, Math.floor((a.clicks || 0) / 50));
        
        return score;
    } catch (err) {
        console.error('Get ad priority score error:', err.message);
        return 0;
    }
}

// ===== Performance Dashboard =====

async function getCampaignStats(campaignId) {
    try {
        const campaign = await pool.query("SELECT * FROM campaigns WHERE id = $1", [campaignId]);
        if (campaign.rows.length === 0) {
            throw new Error('Campaign not found');
        }
        
        const c = campaign.rows[0];
        const ctr = c.impressions > 0 ? (c.clicks / c.impressions) * 100 : 0;
        const actualCpc = c.clicks > 0 ? c.spent / c.clicks : 0;
        const actualCpm = c.impressions > 0 ? (c.spent / c.impressions) * 1000 : 0;
        const budgetRemaining = c.budget - c.spent;
        
        return {
            campaign: c,
            metrics: {
                impressions: c.impressions,
                clicks: c.clicks,
                ctr: parseFloat(ctr.toFixed(2)),
                cpc: parseFloat(actualCpc.toFixed(2)),
                cpm: parseFloat(actualCpm.toFixed(2)),
                budget: c.budget,
                spent: c.spent,
                budgetRemaining: parseFloat(budgetRemaining.toFixed(2))
            }
        };
    } catch (err) {
        console.error('Get campaign stats error:', err.message);
        throw err;
    }
}

// ===== Admin Revenue Dashboard =====

async function getAdminAdRevenue() {
    try {
        const [totalRevenue, activeCampaigns, topCampaigns, dailyRevenue] = await Promise.all([
            pool.query("SELECT COALESCE(SUM(spent), 0) as total FROM campaigns"),
            pool.query("SELECT COUNT(*) as count FROM campaigns WHERE status = 'active'"),
            pool.query(`SELECT c.name, c.spent, c.impressions, c.clicks, a.title as ad_title
                        FROM campaigns c
                        LEFT JOIN ads a ON a.id = c.ad_id
                        ORDER BY c.spent DESC LIMIT 10`),
            pool.query(`SELECT date, SUM(cost) as revenue
                        FROM campaign_analytics
                        GROUP BY date
                        ORDER BY date DESC LIMIT 30`)
        ]);
        
        return {
            total_revenue: totalRevenue.rows[0].total,
            active_campaigns: activeCampaigns.rows[0].count,
            top_campaigns: topCampaigns.rows,
            daily_revenue: dailyRevenue.rows
        };
    } catch (err) {
        console.error('Get admin ad revenue error:', err.message);
        throw err;
    }
}

module.exports = {
    createCampaign,
    updateCampaign,
    pauseCampaign,
    resumeCampaign,
    endCampaign,
    getCampaigns,
    trackImpression,
    trackClick,
    calculateCTR,
    calculateCPM,
    calculateCPC,
    calculateAdPriority,
    calculateSearchScore,
    getTrendingKeywords,
    saveSearch,
    logSearch,
    getPersonalizedFeed,
    markMessageSeen,
    createNotification,
    unreadNotifications,
    getAdPriorityScore,
    getCampaignStats,
    getAdminAdRevenue
};
