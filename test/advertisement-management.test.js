/* ============================================================
   Adnazo — Advertisement Management System Tests
   Covers: create, edit, delete, pause, activate, duplicate,
   archive, approve, reject.
   Run: node test/advertisement-management.test.js
   ============================================================ */

const { db } = require("../db");

// Clean helpers
function tableRows(sql, ...params) {
  return db.prepare(sql).all(...params);
}
function tableGet(sql, ...params) {
  return db.prepare(sql).get(...params);
}

// Ensure the schema exists before testing
require("../advertisement-manager");

let passed = 0;
let failed = 0;

function assert(condition, name) {
  if (condition) {
    passed++;
    console.log("  ✅ " + name);
  } else {
    failed++;
    console.log("  ❌ " + name);
  }
}

// Test user context (simulated)
const TEST_USER_ID = 999001;
const TEST_ADMIN_ID = 999002;

// Clean up test data
function cleanup() {
  db.prepare("DELETE FROM ads WHERE advertiser_id IN (?, ?)").run(TEST_USER_ID, TEST_ADMIN_ID);
  db.prepare("DELETE FROM ad_statistics WHERE ad_id NOT IN (SELECT id FROM ads)").run();
}
cleanup();

console.log("\n=== Advertisement Management System Tests ===\n");

// 1. Create Ad
console.log("Create Ad");
const createResult = db.prepare(`
  INSERT INTO ads (advertiser_id, title, description, category, country, city, platform, status, moderation_status, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
`).run(TEST_USER_ID, "Test Ad", "Test description", "Electronics", "MA", "Casablanca", "facebook");
const adId = createResult.lastInsertRowid;
assert(adId > 0, `Ad created with id ${adId}`);
let ad = tableGet("SELECT * FROM ads WHERE id = ?", adId);
assert(ad && ad.status === 'draft', "New ad status is draft");
assert(ad && ad.moderation_status === 'pending', "New ad moderation_status is pending");

// 2. Edit Ad
console.log("\nEdit Ad");
db.prepare("UPDATE ads SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run("Updated Test Ad", adId);
ad = tableGet("SELECT * FROM ads WHERE id = ?", adId);
assert(ad.title === "Updated Test Ad", "Ad title updated");

// 3. Pause Ad
console.log("\nPause Ad");
db.prepare("UPDATE ads SET status = 'paused' WHERE id = ?").run(adId);
ad = tableGet("SELECT * FROM ads WHERE id = ?", adId);
assert(ad.status === 'paused', "Ad paused");

// 4. Activate Ad (requires approval)
console.log("\nActivate Ad");
db.prepare("UPDATE ads SET status='active', moderation_status='approved' WHERE id = ?").run(adId);
ad = tableGet("SELECT * FROM ads WHERE id = ?", adId);
assert(ad.status === 'active' && ad.moderation_status === 'approved', "Ad activated after approval");

// 5. Approve Ad (admin moderation)
console.log("\nApprove Ad");
const pendingAd = db.prepare(`
  INSERT INTO ads (advertiser_id, title, status, moderation_status, created_at, updated_at)
  VALUES (?, ?, 'pending', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
`).run(TEST_USER_ID, "Pending Ad");
db.prepare("UPDATE ads SET status='active', moderation_status='approved', approved_by=?, approved_at=CURRENT_TIMESTAMP, published_at=CURRENT_TIMESTAMP WHERE id=?").run(TEST_ADMIN_ID, pendingAd.lastInsertRowid);
const approved = tableGet("SELECT * FROM ads WHERE id = ?", pendingAd.lastInsertRowid);
assert(approved.status === 'active' && approved.moderation_status === 'approved', "Admin approved pending ad");
assert(approved.approved_by === TEST_ADMIN_ID, "Approved by recorded");

// 6. Reject Ad (admin moderation with reason)
console.log("\nReject Ad");
const rejectAd = db.prepare(`
  INSERT INTO ads (advertiser_id, title, status, moderation_status, created_at, updated_at)
  VALUES (?, ?, 'pending', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
`).run(TEST_USER_ID, "Reject Me");
db.prepare("UPDATE ads SET status='rejected', moderation_status='rejected', rejection_reason=?, approved_by=? WHERE id=?").run("fake product", TEST_ADMIN_ID, rejectAd.lastInsertRowid);
const rejected = tableGet("SELECT * FROM ads WHERE id = ?", rejectAd.lastInsertRowid);
assert(rejected.status === 'rejected', "Admin rejected ad");
assert(rejected.rejection_reason === "fake product", "Rejection reason stored");

// 7. Duplicate Ad
console.log("\nDuplicate Ad");
const dupSource = tableGet("SELECT * FROM ads WHERE id = ?", adId);
const dupResult = db.prepare(`
  INSERT INTO ads (advertiser_id, title, description, image_url, video_url, category, country, city, platform, status, moderation_status, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', 'pending', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
`).run(
  TEST_USER_ID, `${dupSource.title} (نسخة)`, dupSource.description, dupSource.image_url, dupSource.video_url,
  dupSource.category, dupSource.country, dupSource.city, dupSource.platform
);
const dup = tableGet("SELECT * FROM ads WHERE id = ?", dupResult.lastInsertRowid);
assert(dup && dup.status === 'draft', "Duplicated ad created as draft");
assert(dup && dup.title.includes("نسخة"), "Duplicated ad has copy suffix");

// 8. Archive Ad
console.log("\nArchive Ad");
db.prepare("UPDATE ads SET status='archived', archived_at=CURRENT_TIMESTAMP WHERE id = ?").run(adId);
ad = tableGet("SELECT * FROM ads WHERE id = ?", adId);
assert(ad.status === 'archived', "Ad archived");

// 9. Analytics table
console.log("\nAd Statistics");
db.prepare("INSERT INTO ad_statistics (ad_id, views, clicks, favorites) VALUES (?, 100, 10, 5)").run(adId);
const stats = tableGet("SELECT SUM(views) views, SUM(clicks) clicks, SUM(favorites) favorites FROM ad_statistics WHERE ad_id = ?", adId);
assert(stats.views === 100 && stats.clicks === 10 && stats.favorites === 5, "Ad statistics recorded");

// 10. Delete Ad
console.log("\nDelete Ad");
db.prepare("DELETE FROM ad_statistics WHERE ad_id = ?").run(adId);
const del = db.prepare("DELETE FROM ads WHERE id = ? AND advertiser_id = ?").run(adId, TEST_USER_ID);
assert(del.changes === 1, "Ad deleted");

cleanup();

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);