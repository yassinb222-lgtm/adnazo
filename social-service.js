const { db } = require("./db");

// ===== Follow System (Unified followers table) =====

function followEntity(followerId, type, targetId) {
    return db.prepare(`
        INSERT INTO followers
        (
            follower_id,
            following_type,
            following_id
        )
        VALUES
        (
            ?,
            ?,
            ?
        )
    `).run(
        followerId,
        type,
        targetId
    );
}

function unfollowEntity(followerId, type, targetId) {
    return db.prepare(`
        DELETE FROM followers
        WHERE follower_id = ?
        AND following_type = ?
        AND following_id = ?
    `).run(
        followerId,
        type,
        targetId
    );
}

function getFollowers(type, targetId) {
    return db.prepare(`
        SELECT u.id, u.full_name, u.email, f.created_at AS followed_at
        FROM followers f
        JOIN users u ON u.id = f.follower_id
        WHERE f.following_type = ?
        AND f.following_id = ?
        ORDER BY f.created_at DESC
    `).all(
        type,
        targetId
    );
}

function getFollowing(followerId) {
    return db.prepare(`
        SELECT id, name, 'brand' AS following_type, created_at
        FROM brands
        WHERE id IN (
            SELECT following_id FROM followers
            WHERE follower_id = ? AND following_type = 'brand'
        )
        UNION ALL
        SELECT id, company_name, 'advertiser' AS following_type, created_at
        FROM advertisers
        WHERE id IN (
            SELECT following_id FROM followers
            WHERE follower_id = ? AND following_type = 'advertiser'
        )
        UNION ALL
        SELECT id, name, 'product' AS following_type, created_at
        FROM products
        WHERE id IN (
            SELECT following_id FROM followers
            WHERE follower_id = ? AND following_type = 'product'
        )
    `).all(
        followerId,
        followerId,
        followerId
    );
}

function getFollowerStats(userId) {
    const totalFollowers = db.prepare(`
        SELECT COUNT(*) AS count FROM followers
        WHERE following_type = 'advertiser' AND following_id = ?
    `).get(userId);

    const totalFollowing = db.prepare(`
        SELECT COUNT(*) AS count FROM followers WHERE follower_id = ?
    `).get(userId);

    const growth = db.prepare(`
        SELECT 
            (SELECT COUNT(*) FROM followers WHERE following_type = 'advertiser' AND following_id = ? AND created_at >= datetime('now', '-7 days')) AS new_followers_7d,
            (SELECT COUNT(*) FROM followers WHERE following_type = 'advertiser' AND following_id = ? AND created_at >= datetime('now', '-30 days')) AS new_followers_30d
    `).get(userId, userId);

    const totalFollowersCount = Number(totalFollowers.count || 0);
    const totalFollowingCount = Number(totalFollowing.count || 0);
    const new7d = Number(growth.new_followers_7d || 0);
    const new30d = Number(growth.new_followers_30d || 0);

    const growthRate = totalFollowersCount > 0
        ? ((new7d / totalFollowersCount) * 100).toFixed(1)
        : 0;

    return {
        totalFollowers: totalFollowersCount,
        totalFollowing: totalFollowingCount,
        growthRate: Number(growthRate),
        newFollowers7d: new7d,
        newFollowers30d: new30d
    };
}

// ===== Likes System (Unified likes table) =====

function likeEntity(userId, type, targetId) {
    return db.prepare(`
        INSERT INTO likes
        (
            user_id,
            target_type,
            target_id
        )
        VALUES
        (
            ?,
            ?,
            ?
        )
    `).run(
        userId,
        type,
        targetId
    );
}

function unlikeEntity(userId, type, targetId) {
    return db.prepare(`
        DELETE FROM likes
        WHERE user_id = ?
        AND target_type = ?
        AND target_id = ?
    `).run(
        userId,
        type,
        targetId
    );
}

// ===== Saved Items (Unified saved_items table) =====

function saveItem(userId, type, targetId) {
    return db.prepare(`
        INSERT INTO saved_items
        (
            user_id,
            target_type,
            target_id
        )
        VALUES
        (
            ?,
            ?,
            ?
        )
    `).run(
        userId,
        type,
        targetId
    );
}

function unsaveItem(userId, type, targetId) {
    return db.prepare(`
        DELETE FROM saved_items
        WHERE user_id = ?
        AND target_type = ?
        AND target_id = ?
    `).run(
        userId,
        type,
        targetId
    );
}

// ===== Share System (Unified shares table) =====

function shareItem(userId, targetType, targetId, platform) {
    return db.prepare(`
        INSERT INTO shares
        (
            user_id,
            target_type,
            target_id,
            platform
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
        targetType,
        targetId,
        platform || null
    );
}

function getShareCount(targetType, targetId) {
    return db.prepare(`
        SELECT COUNT(*) AS count FROM shares
        WHERE target_type = ?
        AND target_id = ?
    `).get(
        targetType,
        targetId
    );
}

// ===== Activity Feed (Unified activity_feed table) =====

function createActivity(userId, activityType, targetType, targetId, description) {
    return db.prepare(`
        INSERT INTO activity_feed
        (
            user_id,
            activity_type,
            target_type,
            target_id,
            description
        )
        VALUES
        (
            ?,
            ?,
            ?,
            ?,
            ?
        )
    `).run(
        userId,
        activityType,
        targetType,
        targetId,
        description || null
    );
}

function getActivityFeed(limit = 50) {
    return db.prepare(`
        SELECT * FROM activity_feed
        ORDER BY created_at DESC
        LIMIT ?
    `).all(limit);
}

// ===== Trending Activity =====

function getTrendingActivity(limit = 10) {
    const mostLikedAds = db.prepare(`
        SELECT a.*, COUNT(l.id) AS like_count
        FROM ads a
        LEFT JOIN likes l ON l.target_type = 'ad' AND l.target_id = a.id
        WHERE a.status = 'active'
        GROUP BY a.id
        ORDER BY like_count DESC
        LIMIT ?
    `).all(limit);

    const mostFollowedBrands = db.prepare(`
        SELECT b.*, COUNT(f.id) AS follower_count
        FROM brands b
        LEFT JOIN followers f ON f.following_type = 'brand' AND f.following_id = b.id
        GROUP BY b.id
        ORDER BY follower_count DESC
        LIMIT ?
    `).all(limit);

    const mostViewedProducts = db.prepare(`
        SELECT p.*, COALESCE(pv.view_count, 0) AS view_count
        FROM products p
        LEFT JOIN (
            SELECT product_id, COUNT(*) AS view_count FROM product_views GROUP BY product_id
        ) pv ON pv.product_id = p.id
        ORDER BY view_count DESC
        LIMIT ?
    `).all(limit);

    return {
        mostLikedAds,
        mostFollowedBrands,
        mostViewedProducts
    };
}

module.exports = {
    followEntity,
    unfollowEntity,
    getFollowers,
    getFollowing,
    getFollowerStats,
    likeEntity,
    unlikeEntity,
    saveItem,
    unsaveItem,
    shareItem,
    getShareCount,
    createActivity,
    getActivityFeed,
    getTrendingActivity
};