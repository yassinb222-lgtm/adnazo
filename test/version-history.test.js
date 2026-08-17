const pool = require("../db");

async function runTests() {
    console.log("=== Advertisement Version History Tests ===\n");

    // Test 1: Verify ad_versions table exists
    const tableResult = await pool.query(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'ad_versions'"
    );
    console.log("Test 1 - ad_versions table exists:", tableResult.rows.length > 0);
    if (tableResult.rows.length === 0) {
        console.error("FAIL: ad_versions table not found");
        process.exit(1);
    }

    // Test 2: Verify ad_versions table schema
    const schemaResult = await pool.query("PRAGMA table_info(ad_versions)");
    const columns = schemaResult.rows.map((row) => row.name);
    console.log("Test 2 - ad_versions columns:", columns.join(", "));
    const requiredColumns = ["id", "ad_id", "title", "description", "image_url", "video_url", "version_number", "created_at"];
    const missing = requiredColumns.filter((col) => !columns.includes(col));
    if (missing.length > 0) {
        console.error("FAIL: Missing columns:", missing.join(", "));
        process.exit(1);
    }
    console.log("PASS: All required columns present");

    // Test 3: Insert a test ad and record a version
    const adResult = await pool.query(
        `INSERT INTO ads (advertiser_id, title, description, image_url, video_url, status, is_draft, is_archived)
         VALUES (1, 'Test Ad', 'Test description', '/uploads/ads/test1.jpg', NULL, 'active', false, false)
         RETURNING *`
    );
    const ad = adResult.rows[0];
    console.log("\nTest 3 - Created test ad with id:", ad.id);

    // Record version 1
    await pool.query(
        `INSERT INTO ad_versions (ad_id, version_number, title, description, image_url, video_url)
         VALUES ($1, 1, $2, $3, $4, $5)`,
        [ad.id, ad.title, ad.description, ad.image_url, ad.video_url]
    );
    console.log("PASS: Version 1 recorded");

    // Record version 2 (simulating an update)
    await pool.query(
        `INSERT INTO ad_versions (ad_id, version_number, title, description, image_url, video_url)
         VALUES ($1, 2, $2, $3, $4, $5)`,
        [ad.id, "Updated Test Ad", "Updated description", "/uploads/ads/test2.jpg", "/uploads/ads/test-video.mp4"]
    );
    console.log("PASS: Version 2 recorded");

    // Test 4: Query versions for the ad
    const versionsResult = await pool.query(
        `SELECT id, ad_id, version_number, title, description, image_url, video_url, created_at
         FROM ad_versions
         WHERE ad_id = $1
         ORDER BY version_number DESC`,
        [ad.id]
    );
    console.log("\nTest 4 - Retrieved versions:", versionsResult.rows.length);
    if (versionsResult.rows.length !== 2) {
        console.error("FAIL: Expected 2 versions, got", versionsResult.rows.length);
        process.exit(1);
    }
    console.log("PASS: Retrieved", versionsResult.rows.length, "versions");
    versionsResult.rows.forEach((v) => {
        console.log(`  v${v.version_number}: ${v.title} | ${v.description} | ${v.image_url} | ${v.video_url || 'no video'}`);
    });

    // Test 5: Compare versions
    const v1 = versionsResult.rows.find((v) => v.version_number === 1);
    const v2 = versionsResult.rows.find((v) => v.version_number === 2);
    const fields = ["title", "description", "image_url", "video_url"];
    const changes = fields.map((field) => {
        const oldValue = v1[field] || "";
        const newValue = v2[field] || "";
        return { field, oldValue, newValue, changed: oldValue !== newValue };
    }).filter((change) => change.changed);

    console.log("\nTest 5 - Comparison changes detected:", changes.length);
    changes.forEach((change) => {
        console.log(`  ${change.field}: "${change.oldValue}" -> "${change.newValue}"`);
    });
    if (changes.length < 3) {
        console.error("FAIL: Expected at least 3 changed fields (title, description, image_url)");
        process.exit(1);
    }
    console.log("PASS: Comparison correctly detected changes");

    // Test 6: Restore version 1
    const restoreResult = await pool.query(
        `UPDATE ads
         SET title = $1, description = $2, image_url = $3, video_url = $4
         WHERE id = $5
         RETURNING *`,
        [v1.title, v1.description, v1.image_url, v1.video_url, ad.id]
    );
    const restored = restoreResult.rows[0];
    console.log("\nTest 6 - Restored ad title:", restored.title);
    if (restored.title !== "Test Ad") {
        console.error("FAIL: Restore did not work correctly");
        process.exit(1);
    }
    console.log("PASS: Restore works correctly");

    // Cleanup test data
    await pool.query("DELETE FROM ad_versions WHERE ad_id = $1", [ad.id]);
    await pool.query("DELETE FROM ads WHERE id = $1", [ad.id]);
    console.log("\nCleanup complete. All tests passed!");
}

runTests().catch((err) => {
    console.error("Test failed:", err.message);
    process.exit(1);
});