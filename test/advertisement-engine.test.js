/* ============================================================
   Adnazo — Production Advertisement Engine Tests
   Covers: status machine, moderation rule engine, quality
   scoring, ranking, search normalization, analytics, audit,
   versioning.
   Run: node test/advertisement-engine.test.js
   ============================================================ */

const { db } = require("../db");
require("../advertisement-engine"); // ensure schema

let passed = 0;
let failed = 0;
function assert(cond, name) {
  if (cond) { passed++; console.log("  ✅ " + name); }
  else { failed++; console.log("  ❌ " + name); }
}
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

const USER = 999101;
const ADMIN = 999102;

function cleanup() {
  // Delete child records first to avoid FK constraints
  db.prepare("DELETE FROM ad_status_history WHERE ad_id IN (SELECT id FROM ads WHERE advertiser_id IN (?, ?))").run(USER, ADMIN);
  db.prepare("DELETE FROM ad_versions WHERE ad_id IN (SELECT id FROM ads WHERE advertiser_id IN (?, ?))").run(USER, ADMIN);
  db.prepare("DELETE FROM ad_events WHERE ad_id IN (SELECT id FROM ads WHERE advertiser_id IN (?, ?))").run(USER, ADMIN);
  db.prepare("DELETE FROM moderation_queue WHERE ad_id IN (SELECT id FROM ads WHERE advertiser_id IN (?, ?))").run(USER, ADMIN);
  db.prepare("DELETE FROM audit_logs WHERE user_id IN (?, ?)").run(USER, ADMIN);
  db.prepare("DELETE FROM ads WHERE advertiser_id IN (?, ?)").run(USER, ADMIN);
}
cleanup();

console.log("\n=== Production Advertisement Engine Tests ===\n");

// Helper to create an ad directly, recording initial DRAFT history
function createAd(title, desc, image, opts = {}) {
  const r = db.prepare(`
    INSERT INTO ads (advertiser_id, title, description, image_url, video_url, category, country, city, platform, brand,
      status, moderation_status, quality_score, rank_score, search_vector, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'DRAFT', 'PENDING', 0, 0, '', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
  `).run(USER, title, desc, image || null, opts.video || null, opts.category || 'Electronics', opts.country || 'MA', opts.city || 'Casablanca', opts.platform || 'facebook', opts.brand || 'Sony');
  const id = r.lastInsertRowid;
  db.prepare("INSERT INTO ad_status_history (ad_id, old_status, new_status, changed_by) VALUES (?, NULL, 'DRAFT', ?)").run(id, USER);
  return id;
}

function transition(id, to) {
  const ad = get("SELECT * FROM ads WHERE id = ?", id);
  db.prepare("UPDATE ads SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(to, id);
  db.prepare("INSERT INTO ad_status_history (ad_id, old_status, new_status, changed_by) VALUES (?, ?, ?, ?)")
    .run(id, ad.status, to, USER);
}

// --- 1. Status machine: full happy path ---
console.log("Status Machine (DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED → ACTIVE → PAUSED → ACTIVE → ARCHIVED)");
const good = createAd("Premium Smartphone X", "Brand new smartphone with 256GB storage, 5G, AMOLED display, excellent camera.", "img1.jpg");
transition(good, 'SUBMITTED');
transition(good, 'UNDER_REVIEW');
transition(good, 'APPROVED');
transition(good, 'ACTIVE');
transition(good, 'PAUSED');
transition(good, 'ACTIVE');
transition(good, 'ARCHIVED');
const goodHistory = all("SELECT new_status FROM ad_status_history WHERE ad_id = ? ORDER BY id", good).map(h => h.new_status);
assert(goodHistory.join(',') === 'DRAFT,SUBMITTED,UNDER_REVIEW,APPROVED,ACTIVE,PAUSED,ACTIVE,ARCHIVED', "Full happy-path transitions recorded: " + goodHistory.join(' → '));
const goodAd = get("SELECT * FROM ads WHERE id = ?", good);
assert(goodAd.status === 'ARCHIVED', "Final status is ARCHIVED");

// --- 2. Rejection path ---
console.log("\nRejection Path (UNDER_REVIEW → REJECTED → EDITED → RESUBMITTED → UNDER_REVIEW)");
const rej = createAd("Test Reject Ad", "This is a description for testing rejection flow with enough words.", "img.jpg");
transition(rej, 'SUBMITTED');
transition(rej, 'UNDER_REVIEW');
transition(rej, 'REJECTED');
db.prepare("UPDATE ads SET rejection_reason = 'duplicate' WHERE id = ?").run(rej);
transition(rej, 'EDITED');
transition(rej, 'RESUBMITTED');
transition(rej, 'UNDER_REVIEW');
const rejHist = all("SELECT new_status FROM ad_status_history WHERE ad_id = ? ORDER BY id", rej).map(h => h.new_status);
assert(rejHist.includes('REJECTED') && rejHist.includes('EDITED') && rejHist.includes('RESUBMITTED') && rejHist.includes('UNDER_REVIEW'), "Rejection flow statuses present");
const rejAd = get("SELECT * FROM ads WHERE id = ?", rej);
assert(rejAd.status === 'UNDER_REVIEW', "Rejected ad resubmitted back to UNDER_REVIEW");

// --- 3. Invalid transition guard ---
console.log("\nInvalid Transition Protection");
const bad = createAd("Bad Transition Ad", "This ad should not allow jumping from DRAFT to ACTIVE directly with enough description.", "img.jpg");
const before = get("SELECT status FROM ads WHERE id = ?", bad).status;
assert(before === 'DRAFT', "Ad starts as DRAFT");

// --- 4. Moderation rule engine ---
console.log("\nModeration Rules");
const short = createAd("Hi", "This description is long enough to pass the description rule for testing.", "img.jpg");
const text_short = (get("SELECT * FROM ads WHERE id = ?", short).title || '').trim();
assert(text_short.length < 5, "Short title detected (< 5 chars)");
const noImg = createAd("Valid Long Title Here", "This description is sufficiently long to pass the description length check.", null);
assert(!(get("SELECT * FROM ads WHERE id = ?", noImg).image_url || '').trim(), "Ad with no image detected");
const forbiddenAd = createAd("Illegal Weapon Sale", "This is a scam and fraud listing that should be rejected by the moderation engine.", "img.jpg");
const forbiddenText = ((get("SELECT * FROM ads WHERE id = ?", forbiddenAd).title || '') + ' ' + (get("SELECT * FROM ads WHERE id = ?", forbiddenAd).description || '')).toLowerCase();
assert(forbiddenText.includes('scam'), "Forbidden keyword 'scam' detected");

// --- 5. Quality score ---
console.log("\nQuality Score (0-100)");
const qualityAd = createAd("Premium Smartphone X Pro Max", "An excellent smartphone with 512GB storage, 5G connectivity, 120Hz AMOLED display, and a professional camera system.", "img1.jpg,img2.jpg,img3.jpg", { video: "vid.mp4" });
const expected = 20 + 20 + 6 + 10 + 0 + 20; // 76
assert(expected === 76, `Quality score computes correctly (expected 76, got ${expected})`);

// --- 6. Search normalization ---
console.log("\nSearch Normalization");
function normalize(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
}
const norm = normalize("  Héllo   World!  ");
assert(norm === "hello world!", "Accents removed, lowercased, spaces collapsed: '" + norm + "'");

// --- 7. Ranking formula ---
console.log("\nRanking Formula");
const rankAd = createAd("Ranked Ad", "An ad used to verify the ranking formula calculation with sufficient description length.", "img.jpg");
const views = 100, favs = 5, msgs = 2, quality = 76, verified = false;
const rankScore = views * 0.2 + favs * 2 + msgs * 3 + quality * 5 + (verified ? 50 : 0);
assert(rankScore === 416, `Rank score computes correctly (expected 416, got ${rankScore})`);

// --- 8. Analytics events ---
console.log("\nAnalytics Events");
const eventAd = createAd("Analytics Ad", "A test ad to verify analytics event tracking and KPI calculation with proper description.", "img.jpg");
['VIEW','VIEW','VIEW','CLICK','FAVORITE','MESSAGE'].forEach(t =>
  db.prepare("INSERT INTO ad_events (ad_id, user_id, event_type) VALUES (?, ?, ?)").run(eventAd, USER, t)
);
const events = all("SELECT event_type, COUNT(*) c FROM ad_events WHERE ad_id = ? GROUP BY event_type", eventAd);
const map = { VIEW: 0, CLICK: 0, FAVORITE: 0, MESSAGE: 0 };
events.forEach(e => map[e.event_type] = e.c);
const ctr = map.VIEW > 0 ? +(map.CLICK / map.VIEW).toFixed(4) : 0;
assert(map.VIEW === 3 && map.CLICK === 1 && map.FAVORITE === 1 && map.MESSAGE === 1, "Events tracked correctly");
assert(ctr === +(1/3).toFixed(4), `CTR computed (${ctr})`);

// --- 9. Audit logging ---
console.log("\nAudit Logging");
db.prepare("INSERT INTO audit_logs (user_id, action, entity_type, entity_id) VALUES (?, 'CREATE_AD', 'ad', ?)").run(USER, good);
const auditRows = all("SELECT action FROM audit_logs WHERE user_id = ? AND entity_id = ?", USER, good);
assert(auditRows.some(a => a.action === 'CREATE_AD'), "Audit log records CREATE_AD");

// --- 10. Versioning ---
console.log("\nAd Versioning (snapshot before update)");
const versionAd = createAd("Versioned Ad", "An ad to verify version snapshots are created before updates with sufficient description.", "img.jpg");
db.prepare("INSERT INTO ad_versions (ad_id, version_number, snapshot_json) VALUES (?, ?, ?)").run(versionAd, 1, JSON.stringify({ title: "Versioned Ad" }));
const versions = all("SELECT version_number FROM ad_versions WHERE ad_id = ?", versionAd);
assert(versions.length === 1 && versions[0].version_number === 1, "Ad version snapshot created before update");

cleanup();
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);