// Trust & Reputation System Service
// Handles trust score calculation, fraud detection, badges, and rankings

const pool = require('./db');

// ===== Advertiser Badge =====

function getAdvertiserBadge(score) {
    if (score >= 90) return "Top Advertiser";
    if (score >= 75) return "Trusted Advertiser";
    if (score >= 60) return "Recommended Advertiser";
    return "Standard Advertiser";
}

// ===== Simple Trust Score Calculation =====

function calculateSimpleTrustScore(averageRating, reviewsCount, verified, accountAgeDays) {
    let score = 0;
    score += averageRating * 15;
    score += Math.min(reviewsCount, 100) * 0.5;
    if (verified) score += 20;
    score += Math.min(accountAgeDays, 365) / 10;
    return Math.round(score);
}

// ===== Average Rating Calculation =====

function calculateAverageRating(totalStars, totalReviews) {
    if (totalReviews === 0) {
        return 0;
    }
    return (totalStars / totalReviews).toFixed(1);
}

// ===== Rating Percentage Calculation =====

function getRatingPercentage(stars, totalReviews) {
    if (totalReviews === 0) {
        return 0;
    }
    return ((stars / totalReviews) * 100).toFixed(1);
}

// ===== Verification-Based Trust Score =====

function calculateVerificationTrustScore(data) {
    let score = 0;
    if (data.email_verified) score += 10;
    if (data.phone_verified) score += 10;
    if (data.identity_verified) score += 20;
    if (data.company_verified) score += 25;
    if (data.website_verified) score += 15;
    if (data.active_subscription) score += 10;
    if (data.verified_badge) score += 10;
    return Math.min(score, 100);
}

// ===== Trust Score Calculation =====

async function calculateTrustScore(advertiserId) {
    try {
        // Get approved reviews
        const reviewsResult = await pool.query(
            `SELECT rating, COUNT(*) as count 
             FROM reviews 
             WHERE advertiser_id = $1 AND status = 'approved' AND is_hidden = false
             GROUP BY rating`,
            [advertiserId]
        );

        const reviewCount = reviewsResult.rows.reduce((sum, r) => sum + Number(r.count), 0);
        const totalRating = reviewsResult.rows.reduce((sum, r) => sum + (Number(r.rating) * Number(r.count)), 0);
        const averageRating = reviewCount > 0 ? totalRating / reviewCount : 0;

        // Get verification status
        const verificationResult = await pool.query(
            "SELECT verified, verification_level FROM advertisers WHERE id = $1",
            [advertiserId]
        );
        const verification = verificationResult.rows[0] || { verified: 0, verification_level: 'none' };

        // Get account age
        const accountResult = await pool.query(
            "SELECT created_at FROM advertisers WHERE id = $1",
            [advertiserId]
        );
        const accountAgeDays = accountResult.rows[0] 
            ? Math.max(1, Math.floor((Date.now() - new Date(accountResult.rows[0].created_at).getTime()) / 86400000))
            : 1;

        // Get ads quality metrics
        const adsResult = await pool.query(
            `SELECT COUNT(*) as ad_count, 
                    COALESCE(SUM(views), 0) as total_views,
                    COALESCE(SUM(favorites), 0) as total_favorites,
                    COALESCE(SUM(clicks), 0) as total_clicks
             FROM ads 
             WHERE advertiser_id = $1 AND status = 'active'`,
            [advertiserId]
        );
        const ads = adsResult.rows[0] || { ad_count: 0, total_views: 0, total_favorites: 0, total_clicks: 0 };

        // Get fraud penalties
        const fraudResult = await pool.query(
            `SELECT COALESCE(SUM(CASE WHEN is_resolved = false THEN 10 ELSE 5 END), 0) as penalty
             FROM fraud_flags 
             WHERE advertiser_id = $1`,
            [advertiserId]
        );
        const fraudPenalty = Number(fraudResult.rows[0]?.penalty || 0);

        // Calculate components
        // 1. Rating component (0-40 points)
        const ratingComponent = averageRating * 8;

        // 2. Review count component (0-20 points)
        const reviewComponent = Math.min(20, reviewCount * 2);

        // 3. Verification bonus (0-20 points)
        let verificationBonus = 0;
        if (verification.verified) {
            if (verification.verification_level === 'premium') verificationBonus = 20;
            else if (verification.verification_level === 'business') verificationBonus = 15;
            else verificationBonus = 10;
        }

        // 4. Account age bonus (0-10 points)
        const accountAgeBonus = Math.min(10, Math.floor(accountAgeDays / 30));

        // 5. Ads quality score (0-10 points)
        const adCount = Number(ads.ad_count || 0);
        const totalViews = Number(ads.total_views || 0);
        const totalFavorites = Number(ads.total_favorites || 0);
        const totalClicks = Number(ads.total_clicks || 0);
        const adsQualityScore = Math.min(10, 
            (adCount * 0.5) + 
            (totalViews > 0 ? Math.min(3, totalViews / 100) : 0) + 
            (totalFavorites > 0 ? Math.min(2, totalFavorites / 10) : 0) + 
            (totalClicks > 0 ? Math.min(2, totalClicks / 50) : 0)
        );

        // Calculate total trust score (0-100)
        const trustScore = Math.max(0, Math.min(100, 
            ratingComponent + reviewComponent + verificationBonus + accountAgeBonus + adsQualityScore - fraudPenalty
        ));

        // Save trust score
        await pool.query(
            `INSERT INTO trust_scores 
             (advertiser_id, trust_score, average_rating, review_count, verification_bonus, account_age_bonus, ads_quality_score, fraud_penalty, calculated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
             ON CONFLICT(advertiser_id) DO UPDATE SET
                trust_score = $2,
                average_rating = $3,
                review_count = $4,
                verification_bonus = $5,
                account_age_bonus = $6,
                ads_quality_score = $7,
                fraud_penalty = $8,
                calculated_at = CURRENT_TIMESTAMP`,
            [advertiserId, trustScore, averageRating, reviewCount, verificationBonus, accountAgeBonus, adsQualityScore, fraudPenalty]
        );

        // Award badges based on trust score
        await awardBadges(advertiserId, trustScore, reviewCount, averageRating, verification);

        return {
            advertiser_id: advertiserId,
            trust_score: trustScore,
            average_rating: averageRating,
            review_count: reviewCount,
            verification_bonus: verificationBonus,
            account_age_bonus: accountAgeBonus,
            ads_quality_score: adsQualityScore,
            fraud_penalty: fraudPenalty
        };
    } catch (err) {
        console.error('Error calculating trust score:', err.message);
        return null;
    }
}

// ===== Badge Awarding =====

async function awardBadges(advertiserId, trustScore, reviewCount, averageRating, verification) {
    const badges = [];

    // Top Advertiser: trust score >= 90
    if (trustScore >= 90) {
        badges.push({ type: 'top_advertiser', name: 'Top Advertiser' });
    }

    // Trusted Advertiser: trust score >= 70
    if (trustScore >= 70) {
        badges.push({ type: 'trusted_advertiser', name: 'Trusted Advertiser' });
    }

    // Recommended Advertiser: average rating >= 4.5 and review count >= 5
    if (averageRating >= 4.5 && reviewCount >= 5) {
        badges.push({ type: 'recommended_advertiser', name: 'Recommended Advertiser' });
    }

    // Premium Advertiser: verified with premium level
    if (verification.verified && verification.verification_level === 'premium') {
        badges.push({ type: 'premium_advertiser', name: 'Premium Advertiser' });
    }

    // Save badges
    for (const badge of badges) {
        await pool.query(
            `INSERT INTO reputation_badges (advertiser_id, badge_type, badge_name)
             VALUES ($1, $2, $3)
             ON CONFLICT(advertiser_id, badge_type) DO NOTHING`,
            [advertiserId, badge.type, badge.name]
        );
    }

    return badges;
}

// ===== Fraud Detection =====

async function detectFraud(reviewId, advertiserId, userId) {
    const flags = [];

    // 1. Check for duplicate reviews (same user reviewing same advertiser)
    const duplicateResult = await pool.query(
        "SELECT COUNT(*) as count FROM reviews WHERE advertiser_id = $1 AND user_id = $2",
        [advertiserId, userId]
    );
    if (Number(duplicateResult.rows[0].count) > 1) {
        flags.push({ type: 'duplicate_review', reason: 'User has multiple reviews for the same advertiser' });
    }

    // 2. Check for spam (very short reviews or excessive punctuation)
    const reviewResult = await pool.query("SELECT review_text FROM reviews WHERE id = $1", [reviewId]);
    const reviewText = reviewResult.rows[0]?.review_text || '';
    if (reviewText.length < 10) {
        flags.push({ type: 'spam_review', reason: 'Review text is too short (likely spam)' });
    }
    const exclamationCount = (reviewText.match(/!/g) || []).length;
    if (exclamationCount > 5) {
        flags.push({ type: 'spam_review', reason: 'Excessive exclamation marks detected' });
    }

    // 3. Check for fake reviews (user account age < 7 days)
    const userResult = await pool.query(
        "SELECT created_at FROM users WHERE id = $1",
        [userId]
    );
    if (userResult.rows[0]) {
        const userAgeDays = Math.floor((Date.now() - new Date(userResult.rows[0].created_at).getTime()) / 86400000);
        if (userAgeDays < 7) {
            flags.push({ type: 'suspicious_account', reason: 'User account is less than 7 days old' });
        }
    }

    // 4. Check for rating manipulation (all 5-star or all 1-star from same user)
    const ratingResult = await pool.query(
        "SELECT rating FROM reviews WHERE user_id = $1 ORDER BY created_at DESC LIMIT 10",
        [userId]
    );
    if (ratingResult.rows.length >= 3) {
        const ratings = ratingResult.rows.map(r => Number(r.rating));
        const allSame = ratings.every(r => r === ratings[0]);
        if (allSame && (ratings[0] === 5 || ratings[0] === 1)) {
            flags.push({ type: 'fake_review', reason: 'User consistently gives the same extreme rating' });
        }
    }

    // Save fraud flags
    for (const flag of flags) {
        await pool.query(
            `INSERT INTO fraud_flags (review_id, advertiser_id, user_id, flag_type, reason)
             VALUES ($1, $2, $3, $4, $5)`,
            [reviewId, advertiserId, userId, flag.type, flag.reason]
        );
    }

    // If fraud detected, flag the review
    if (flags.length > 0) {
        await pool.query(
            "UPDATE reviews SET is_flagged = true, flag_reason = $1 WHERE id = $2",
            [flags.map(f => f.reason).join('; '), reviewId]
        );
    }

    return flags;
}

// ===== Rankings =====

async function getAdvertiserRankings(limit = 20) {
    try {
        const result = await pool.query(
            `SELECT 
                a.id, a.company_name, a.verified, a.verification_level,
                COALESCE(ts.trust_score, 0) as trust_score,
                COALESCE(ts.average_rating, 0) as average_rating,
                COALESCE(ts.review_count, 0) as review_count,
                (SELECT COUNT(*) FROM ads WHERE advertiser_id = a.id AND status = 'active') as ad_count,
                (SELECT COALESCE(SUM(views), 0) FROM ads WHERE advertiser_id = a.id) as total_views,
                (SELECT COUNT(*) FROM brand_followers bf JOIN brands b ON b.id = bf.brand_id 
                 WHERE b.id IN (SELECT DISTINCT brand_id FROM ads WHERE advertiser_id = a.id)) as followers
             FROM advertisers a
             LEFT JOIN trust_scores ts ON ts.advertiser_id = a.id
             ORDER BY ts.trust_score DESC, ts.average_rating DESC, total_views DESC
             LIMIT $1`,
            [limit]
        );
        return result.rows;
    } catch (err) {
        console.error('Error getting rankings:', err.message);
        return [];
    }
}

// ===== Get Advertiser Reputation =====

async function getAdvertiserReputation(advertiserId) {
    try {
        // Get or calculate trust score
        let trustScore = await pool.query(
            "SELECT * FROM trust_scores WHERE advertiser_id = $1",
            [advertiserId]
        );

        if (trustScore.rows.length === 0) {
            const calculated = await calculateTrustScore(advertiserId);
            if (calculated) {
                trustScore = await pool.query(
                    "SELECT * FROM trust_scores WHERE advertiser_id = $1",
                    [advertiserId]
                );
            }
        }

        // Get badges
        const badges = await pool.query(
            "SELECT badge_type, badge_name, awarded_at FROM reputation_badges WHERE advertiser_id = $1",
            [advertiserId]
        );

        // Get reviews
        const reviews = await pool.query(
            `SELECT r.*, u.full_name as user_name
             FROM reviews r
             JOIN users u ON u.id = r.user_id
             WHERE r.advertiser_id = $1 AND r.status = 'approved' AND r.is_hidden = false
             ORDER BY r.created_at DESC`,
            [advertiserId]
        );

        // Get advertiser info
        const advertiser = await pool.query(
            "SELECT id, company_name, verified, verification_level, verification_date, created_at, phone FROM advertisers WHERE id = $1",
            [advertiserId]
        );

        return {
            advertiser: advertiser.rows[0] || null,
            trust_score: trustScore.rows[0] || null,
            badges: badges.rows,
            reviews: reviews.rows
        };
    } catch (err) {
        console.error('Error getting reputation:', err.message);
        return null;
    }
}

module.exports = {
    calculateTrustScore,
    calculateVerificationTrustScore,
    calculateSimpleTrustScore,
    calculateAverageRating,
    getRatingPercentage,
    getAdvertiserBadge,
    awardBadges,
    detectFraud,
    getAdvertiserRankings,
    getAdvertiserReputation
};
