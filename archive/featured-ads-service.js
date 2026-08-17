const db = require('./db');

// Get pricing for a promotion type and duration
async function getPricing(promotionType, durationDays) {
    const result = await db.query(
        `SELECT * FROM featured_pricing 
         WHERE promotion_type = $1 AND duration_days = $2 AND is_active = true`,
        [promotionType, durationDays]
    );
    return result.rows[0] || null;
}

// Get all pricing options
async function getAllPricing() {
    const result = await db.query(
        `SELECT * FROM featured_pricing WHERE is_active = true ORDER BY promotion_type, duration_days`
    );
    return result.rows;
}

// Create a featured promotion request
async function createPromotion({ userId, adId, promotionType, durationDays }) {
    try {
        // Validate ad exists and belongs to user
        const adResult = await db.query(
            "SELECT * FROM ads WHERE id = $1 AND advertiser_id = $2",
            [adId, userId]
        );
        if (adResult.rows.length === 0) {
            throw new Error('Ad not found or does not belong to you');
        }

        // Get pricing
        const pricing = await getPricing(promotionType, durationDays);
        if (!pricing) {
            throw new Error('Invalid promotion type or duration');
        }

        // Calculate end date
        const startDate = new Date();
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + durationDays);

        // Create promotion
        const result = await db.query(
            `INSERT INTO featured_promotions 
             (ad_id, user_id, promotion_type, duration_days, start_date, end_date, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'pending')
             RETURNING *`,
            [adId, userId, promotionType, durationDays, startDate.toISOString(), endDate.toISOString()]
        );

        const promotion = result.rows[0];

        // Create notification for admins
        await createAdminNotification(promotion);

        return {
            success: true,
            promotion,
            pricing,
            message: 'Promotion request submitted successfully. Waiting for admin approval.'
        };
    } catch (err) {
        console.error('Create promotion error:', err);
        throw err;
    }
}

// Create admin notification
async function createAdminNotification(promotion) {
    try {
        const admins = await db.query("SELECT id FROM users WHERE role = 'admin'");
        for (const admin of admins.rows) {
            await db.query(
                `INSERT INTO notifications 
                 (user_id, type, title, message, metadata)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    admin.id,
                    'featured_promotion_request',
                    'New Featured Ad Request',
                    `Advertiser requested featured promotion for ad #${promotion.ad_id}`,
                    JSON.stringify({ promotionId: promotion.id, adId: promotion.ad_id, userId: promotion.user_id })
                ]
            );
        }
    } catch (err) {
        console.error('Notification error:', err);
    }
}

// Get user's promotions
async function getUserPromotions(userId) {
    try {
        const result = await db.query(
            `SELECT fp.*, a.title, a.image_url, a.category, a.platform,
                     fp_analytics.views, fp_analytics.clicks, fp_analytics.favorites, fp_analytics.shares
             FROM featured_promotions fp
             JOIN ads a ON a.id = fp.ad_id
             LEFT JOIN (
                 SELECT promotion_id, 
                        SUM(views) as views, 
                        SUM(clicks) as clicks, 
                        SUM(favorites) as favorites, 
                        SUM(shares) as shares
                 FROM featured_analytics
                 GROUP BY promotion_id
             ) fp_analytics ON fp_analytics.promotion_id = fp.id
             WHERE fp.user_id = $1
             ORDER BY fp.created_at DESC`,
            [userId]
        );
        return result.rows;
    } catch (err) {
        console.error('Get user promotions error:', err);
        throw err;
    }
}

// Get all promotions (admin)
async function getAllPromotions(status = null) {
    try {
        let query = `
            SELECT fp.*, a.title, a.image_url, a.category, a.platform,
                   u.full_name as user_name, u.email as user_email,
                   admin.full_name as reviewed_by_name
            FROM featured_promotions fp
            JOIN ads a ON a.id = fp.ad_id
            JOIN users u ON u.id = fp.user_id
            LEFT JOIN users admin ON admin.id = fp.reviewed_by
        `;
        const params = [];
        
        if (status) {
            query += ' WHERE fp.status = $1';
            params.push(status);
        }
        
        query += ' ORDER BY fp.created_at DESC';
        
        const result = await db.query(query, params);
        return result.rows;
    } catch (err) {
        console.error('Get all promotions error:', err);
        throw err;
    }
}

// Approve promotion (admin)
async function approvePromotion(promotionId, adminId, adminNotes = null) {
    try {
        const result = await db.query(
            `UPDATE featured_promotions 
             SET status = 'approved', 
                 reviewed_by = $1, 
                 reviewed_at = CURRENT_TIMESTAMP,
                 admin_notes = $2,
                 start_date = CURRENT_TIMESTAMP,
                 end_date = datetime('now', '+' || (SELECT duration_days FROM featured_promotions WHERE id = $3) || ' days')
             WHERE id = $3
             RETURNING *`,
            [adminId, adminNotes, promotionId]
        );

        if (result.rows.length === 0) {
            throw new Error('Promotion not found');
        }

        const promotion = result.rows[0];

        // Mark ad as featured
        await db.query(
            'UPDATE ads SET is_featured = 1 WHERE id = $1',
            [promotion.ad_id]
        );

        // Notify user
        await notifyUser(promotion.user_id, 'promotion_approved', 
            'Promotion Approved',
            `Your featured promotion for ad #${promotion.ad_id} has been approved and is now active!`,
            { promotionId: promotion.id, adId: promotion.ad_id }
        );

        return {
            success: true,
            promotion: result.rows[0],
            message: 'Promotion approved successfully'
        };
    } catch (err) {
        console.error('Approve promotion error:', err);
        throw err;
    }
}

// Reject promotion (admin)
async function rejectPromotion(promotionId, adminId, adminNotes) {
    try {
        const result = await db.query(
            `UPDATE featured_promotions 
             SET status = 'rejected', 
                 reviewed_by = $1, 
                 reviewed_at = CURRENT_TIMESTAMP,
                 admin_notes = $2
             WHERE id = $3
             RETURNING *`,
            [adminId, adminNotes, promotionId]
        );

        if (result.rows.length === 0) {
            throw new Error('Promotion not found');
        }

        const promotion = result.rows[0];

        // Notify user
        await notifyUser(promotion.user_id, 'promotion_rejected',
            'Promotion Rejected',
            `Your featured promotion for ad #${promotion.ad_id} has been rejected. Reason: ${adminNotes || 'No reason provided'}`,
            { promotionId: promotion.id, adId: promotion.ad_id }
        );

        return {
            success: true,
            promotion: result.rows[0],
            message: 'Promotion rejected'
        };
    } catch (err) {
        console.error('Reject promotion error:', err);
        throw err;
    }
}

// Force feature ad (admin)
async function forceFeatureAd(adId, adminId, durationDays = 30) {
    try {
        // Get ad owner
        const adResult = await db.query(
            "SELECT advertiser_id FROM ads WHERE id = $1",
            [adId]
        );
        
        if (adResult.rows.length === 0) {
            throw new Error('Ad not found');
        }

        const userId = adResult.rows[0].advertiser_id;
        const endDate = new Date();
        endDate.setDate(endDate.getDate() + durationDays);

        // Create promotion
        const result = await db.query(
            `INSERT INTO featured_promotions 
             (ad_id, user_id, promotion_type, duration_days, start_date, end_date, status, reviewed_by, reviewed_at)
             VALUES ($1, $2, 'sponsored', $3, CURRENT_TIMESTAMP, $4, 'active', $5, CURRENT_TIMESTAMP)
             RETURNING *`,
            [adId, userId, durationDays, endDate.toISOString(), adminId]
        );

        // Mark ad as featured
        await db.query(
            'UPDATE ads SET is_featured = 1 WHERE id = $1',
            [adId]
        );

        return {
            success: true,
            promotion: result.rows[0],
            message: 'Ad force featured successfully'
        };
    } catch (err) {
        console.error('Force feature ad error:', err);
        throw err;
    }
}

// Remove featured status (admin)
async function removeFeaturedStatus(adId, adminId) {
    try {
        // Update all active promotions for this ad
        await db.query(
            `UPDATE featured_promotions 
             SET status = 'expired', 
                 end_date = CURRENT_TIMESTAMP
             WHERE ad_id = $1 AND status IN ('active', 'approved')`,
            [adId]
        );

        // Remove featured flag from ad
        await db.query(
            'UPDATE ads SET is_featured = 0 WHERE id = $1',
            [adId]
        );

        return {
            success: true,
            message: 'Featured status removed successfully'
        };
    } catch (err) {
        console.error('Remove featured status error:', err);
        throw err;
    }
}

// Track analytics
async function trackAnalytics(promotionId, adId, metrics = {}) {
    try {
        const today = new Date().toISOString().split('T')[0];
        
        const result = await db.query(
            `INSERT INTO featured_analytics 
             (promotion_id, ad_id, views, clicks, favorites, shares, date)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT(promotion_id, date) 
             DO UPDATE SET 
                views = views + $3,
                clicks = clicks + $4,
                favorites = favorites + $5,
                shares = shares + $6
             RETURNING *`,
            [
                promotionId, 
                adId, 
                metrics.views || 0, 
                metrics.clicks || 0, 
                metrics.favorites || 0, 
                metrics.shares || 0,
                today
            ]
        );

        return result.rows[0];
    } catch (err) {
        console.error('Track analytics error:', err);
        throw err;
    }
}

// Get promotion analytics
async function getPromotionAnalytics(promotionId) {
    try {
        const result = await db.query(
            `SELECT * FROM featured_analytics 
             WHERE promotion_id = $1 
             ORDER BY date DESC`,
            [promotionId]
        );
        return result.rows;
    } catch (err) {
        console.error('Get promotion analytics error:', err);
        throw err;
    }
}

// Get featured ads for homepage
async function getFeaturedAds(limit = 12, placementType = null) {
    try {
        let query = `
            SELECT a.*, fp.promotion_type, fp.end_date
            FROM ads a
            JOIN featured_promotions fp ON fp.ad_id = a.id
            WHERE a.status = 'active' 
            AND (a.is_archived IS NULL OR a.is_archived = false)
            AND fp.status = 'active'
            AND fp.end_date > CURRENT_TIMESTAMP
        `;
        const params = [];

        if (placementType) {
            query += ' AND fp.promotion_type = $1';
            params.push(placementType);
        }

        query += ' ORDER BY fp.created_at DESC LIMIT $' + (params.length + 1);
        params.push(limit);

        const result = await db.query(query, params);
        return result.rows;
    } catch (err) {
        console.error('Get featured ads error:', err);
        throw err;
    }
}

// Notify user helper
async function notifyUser(userId, type, title, message, metadata = {}) {
    try {
        await db.query(
            `INSERT INTO notifications (user_id, type, title, message, metadata)
             VALUES ($1, $2, $3, $4, $5)`,
            [userId, type, title, message, JSON.stringify(metadata)]
        );
    } catch (err) {
        console.error('Notify user error:', err);
    }
}

// Check and update expired promotions
async function updateExpiredPromotions() {
    try {
        // Find expired promotions
        const expired = await db.query(
            `UPDATE featured_promotions 
             SET status = 'expired'
             WHERE status = 'active' 
             AND end_date <= CURRENT_TIMESTAMP
             RETURNING ad_id`,
            []
        );

        // Remove featured flag from expired ads
        if (expired.rows.length > 0) {
            for (const row of expired.rows) {
                await db.query(
                    'UPDATE ads SET is_featured = 0 WHERE id = $1',
                    [row.ad_id]
                );
            }
        }

        return { updated: expired.rows.length };
    } catch (err) {
        console.error('Update expired promotions error:', err);
        throw err;
    }
}

module.exports = {
    getPricing,
    getAllPricing,
    createPromotion,
    getUserPromotions,
    getAllPromotions,
    approvePromotion,
    rejectPromotion,
    forceFeatureAd,
    removeFeaturedStatus,
    trackAnalytics,
    getPromotionAnalytics,
    getFeaturedAds,
    updateExpiredPromotions
};