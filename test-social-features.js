const { db } = require("./db");
const socialService = require("./social-service");

function testSocialFeatures() {
    console.log("=== Testing Social Features System ===\n");

    // 1. Verify tables exist
    console.log("--- Database Tables ---");
    const tables = [
        "followers",
        "likes", "saved_items", "shares",
        "activity_feed", "trending_activity"
    ];
    for (const table of tables) {
        const result = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
        console.log(`${table}: ${result ? "EXISTS" : "MISSING"}`);
    }

    // 2. Test follow system
    console.log("\n--- Follow System ---");
    try {
        const followResult = socialService.followEntity(1, "brand", 1);
        console.log("Follow brand 1:", JSON.stringify(followResult));
    } catch (err) {
        console.log("Follow error:", err.message);
    }

    // 3. Test likes system
    console.log("\n--- Likes System ---");
    try {
        const likeResult = socialService.likeEntity(1, "ad", 1);
        console.log("Like ad 1:", JSON.stringify(likeResult));
    } catch (err) {
        console.log("Like error:", err.message);
    }

    // 4. Test saved items
    console.log("\n--- Saved Items ---");
    try {
        const saveResult = socialService.saveItem(1, "ad", 1);
        console.log("Save ad 1:", JSON.stringify(saveResult));
    } catch (err) {
        console.log("Save error:", err.message);
    }

    // 5. Test share system
    console.log("\n--- Share System ---");
    try {
        const shareResult = socialService.shareItem(1, "ad", 1, "facebook");
        console.log("Share ad 1:", JSON.stringify(shareResult));
        const count = socialService.getShareCount("ad", 1);
        console.log("Share count:", count.count);
    } catch (err) {
        console.log("Share error:", err.message);
    }

    // 6. Test activity feed
    console.log("\n--- Activity Feed ---");
    try {
        socialService.createActivity(1, "new_ad", "ad", 1, "New ad published");
        const feed = socialService.getActivityFeed(5);
        console.log("Activity feed items:", feed.length);
    } catch (err) {
        console.log("Activity feed error:", err.message);
    }

    // 7. Test trending activity
    console.log("\n--- Trending Activity ---");
    try {
        const trending = socialService.getTrendingActivity(5);
        console.log("Most liked ads:", trending.mostLikedAds.length);
        console.log("Most followed brands:", trending.mostFollowedBrands.length);
        console.log("Most viewed products:", trending.mostViewedProducts.length);
    } catch (err) {
        console.log("Trending error:", err.message);
    }

    // 8. Test follower stats
    console.log("\n--- Follower Stats ---");
    try {
        const stats = socialService.getFollowerStats(1);
        console.log("Stats:", JSON.stringify(stats));
    } catch (err) {
        console.log("Stats error:", err.message);
    }

    console.log("\n=== Social Features Test Complete ===");
}

testSocialFeatures();
process.exit(0);