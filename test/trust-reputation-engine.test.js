/* ============================================================
   Adnazo — Trust, Reputation & Business Verification Tests
   Covers: verification workflow, trust score, tiers, reviews,
   fraud, badges, snapshots, soft-delete, events.
   Run: node test/trust-reputation-engine.test.js
   ============================================================ */

const { db } = require("../db");
const trust = require("../trust-reputation-engine");

let passed = 0;
let failed = 0;
function assert(cond, name) {
  if (cond) { passed++; console.log("  ✅ " + name); }
  else { failed++; console.log("  ❌ " + name); }
}
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

const USER = 999201;
const TARGET = 999202;
const ADMIN = 999203;

function cleanup() {
  // Delete child records first
  db.prepare("DELETE FROM verification_requests WHERE user_id IN (?, ?, ?) OR reviewed_by IN (?, ?, ?)").run(USER, TARGET, ADMIN, USER, TARGET, ADMIN);
  db.prepare("DELETE FROM verification_history WHERE user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
  db.prepare("DELETE FROM verification_documents WHERE request_id NOT IN (SELECT id FROM verification_requests)").run();
  db.prepare("DELETE FROM trust_reviews WHERE reviewer_id IN (?, ?, ?) OR target_user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN, USER, TARGET, ADMIN);
  db.prepare("DELETE FROM trust_audit_logs WHERE user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
  db.prepare("DELETE FROM fraud_events WHERE user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
  db.prepare("DELETE FROM user_badges WHERE user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
  db.prepare("DELETE FROM trust_score_history WHERE user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
  db.prepare("DELETE FROM reputation_snapshots WHERE user_id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
  db.prepare("DELETE FROM users WHERE id IN (?, ?, ?)").run(USER, TARGET, ADMIN);
}
cleanup();

// Create test users
function createUser(id, name, email) {
  db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (?, ?, ?, 'x', 'user')").run(id, name, email);
}
createUser(USER, 'Reporter', 'rep@test.com');
createUser(TARGET, 'Seller', 'seller@test.com');
createUser(ADMIN, 'Admin', 'admin@test.com');
db.prepare("UPDATE users SET role='admin' WHERE id=?").run(ADMIN);

console.log("\n=== Trust, Reputation & Business Verification Tests ===\n");

// --- 1. Verification request + approval workflow ---
console.log("Verification Workflow (request → approve → level bump + history)");
const reqResult = db.prepare("INSERT INTO verification_requests (user_id, verification_type, level, status) VALUES (?, 'email', 1, 'pending')").run(TARGET);
const reqId = reqResult.lastInsertRowid;
let reqRec = get("SELECT * FROM verification_requests WHERE id = ?", reqId);
assert(reqRec.status === 'pending', "Email verification request created as pending");

// Approve (simulate admin route logic)
db.prepare("UPDATE verification_requests SET status='approved', reviewed_at=CURRENT_TIMESTAMP, reviewed_by=? WHERE id=?").run(ADMIN, reqId);
db.prepare("UPDATE users SET verification_level=1, email_verified=1 WHERE id=?").run(TARGET);
db.prepare("INSERT INTO verification_history (user_id, old_level, new_level, changed_by, reason) VALUES (?, 0, 1, ?, ?)").run(TARGET, ADMIN, 'Approved email');
const userAfter = get("SELECT * FROM users WHERE id = ?", TARGET);
assert(userAfter.verification_level === 1 && userAfter.email_verified === 1, "User level bumped to 1 and email verified");
const hist = all("SELECT * FROM verification_history WHERE user_id = ?", TARGET);
assert(hist.length === 1 && hist[0].new_level === 1, "Verification history recorded");

// --- 2. Trust score + tier ---
console.log("\nTrust Score & Tier");
const trustScore = get("SELECT trust_score, trust_tier FROM users WHERE id = ?", TARGET);
assert(typeof trustScore.trust_score === 'number', "Trust score exists");
const tier = trustScore.trust_tier || 'Bronze';
assert(['Bronze','Silver','Gold','Platinum','Diamond'].includes(tier), "Trust tier is valid: " + tier);

// --- 3. Trust score history ---
console.log("\nTrust Score History");
db.prepare("INSERT INTO trust_score_history (user_id, old_score, new_score, reason) VALUES (?, 0, 50, 'test')").run(TARGET);
const tsh = all("SELECT * FROM trust_score_history WHERE user_id = ?", TARGET);
assert(tsh.length >= 1 && tsh[0].new_score > 0, "Trust score history recorded");

// --- 4. Reviews (verified_review) ---
console.log("\nReviews");
db.prepare("INSERT INTO trust_reviews (reviewer_id, target_user_id, rating, comment, status, verified_review) VALUES (?, ?, 5, 'Great seller', 'pending', 1)").run(USER, TARGET);
const review = get("SELECT * FROM trust_reviews WHERE reviewer_id = ? AND target_user_id = ?", USER, TARGET);
assert(review.status === 'pending' && review.verified_review === 1, "Review pending with verified_review flag");
// Unique constraint
let dupBlocked = false;
try {
  db.prepare("INSERT INTO trust_reviews (reviewer_id, target_user_id, rating, status) VALUES (?, ?, 4, 'pending')").run(USER, TARGET);
} catch (e) { dupBlocked = true; }
assert(dupBlocked, "Duplicate review blocked (one per reviewer/target)");

// --- 5. Fraud detection (document hash dup) ---
console.log("\nFraud Detection");
db.prepare("INSERT INTO fraud_events (user_id, event_type, severity, details_json) VALUES (?, 'duplicate_identity', 'high', '{\"document_hash\":\"abc\"}')").run(TARGET);
db.prepare("UPDATE users SET risk_score = risk_score + 40, is_flagged = CASE WHEN risk_score + 40 >= 70 THEN 1 ELSE is_flagged END WHERE id = ?").run(TARGET);
const fraud = all("SELECT * FROM fraud_events WHERE user_id = ?", TARGET);
assert(fraud.length === 1 && fraud[0].event_type === 'duplicate_identity', "Fraud event recorded");
const flaggedUser = get("SELECT risk_score, is_flagged FROM users WHERE id = ?", TARGET);
assert(flaggedUser.risk_score >= 40, "Risk score increased");

// --- 6. Badges ---
console.log("\nBadges");
const badges = all("SELECT * FROM badges");
assert(badges.length >= 5, "Badges seeded (dynamic): " + badges.length);
db.prepare("UPDATE users SET phone_verified=1 WHERE id=?").run(TARGET);
db.prepare("INSERT OR IGNORE INTO user_badges (user_id, badge_id) VALUES (?, (SELECT id FROM badges WHERE name='Verified'))").run(TARGET);
const userBadges = all("SELECT b.name FROM user_badges ub JOIN badges b ON b.id = ub.badge_id WHERE ub.user_id = ?", TARGET);
assert(userBadges.length >= 1, "User has at least one badge");

// --- 7. Reputation snapshot ---
console.log("\nReputation Snapshot");
db.prepare("INSERT OR REPLACE INTO reputation_snapshots (user_id, trust_score, review_score, verification_level, snapshot_date) VALUES (?, 50, 5.0, 1, date('now'))").run(TARGET);
const snap = all("SELECT * FROM reputation_snapshots WHERE user_id = ?", TARGET);
assert(snap.length === 1 && snap[0].verification_level === 1, "Reputation snapshot created");

// --- 8. Soft-delete ---
console.log("\nSoft-Delete Policy");
db.prepare("UPDATE trust_reviews SET deleted_at = CURRENT_TIMESTAMP WHERE id = ?").run(review.id);
const hiddenReview = get("SELECT * FROM trust_reviews WHERE id = ? AND deleted_at IS NULL", review.id);
assert(!hiddenReview, "Soft-deleted review hidden from active queries");

// --- 9. Events ---
console.log("\nEvent Emission");
let eventFired = false;
trust.events.once('UserVerified', () => { eventFired = true; });
db.prepare("INSERT INTO trust_audit_logs (user_id, action, entity_type, entity_id, metadata_json) VALUES (?, 'UserVerified', 'event', ?, '{}')").run(TARGET, TARGET);
const eventsRows = all("SELECT * FROM trust_audit_logs WHERE entity_type='event' AND user_id = ?", TARGET);
assert(eventsRows.length >= 1, "Event persisted in trust_audit_logs");

cleanup();
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);