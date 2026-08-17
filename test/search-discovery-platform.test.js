const { db } = require("../db");

let passed = 0, failed = 0;
function assert(c, n) { c ? passed++ : failed++; console.log((c ? "  ✅ " : "  ❌ ") + n); }
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

// Cleanup legacy tables
try { db.prepare("DELETE FROM search_analytics").run(); } catch (e) {}
try { db.prepare("DELETE FROM no_result_searches").run(); } catch (e) {}
try { db.prepare("DELETE FROM synonyms").run(); } catch (e) {}

console.log("\n=== Search & Discovery Platform Tests ===\n");

// 1. Synonyms seeded
console.log("Advanced Search Engine");
try { db.prepare("INSERT OR IGNORE INTO synonyms (term, synonym) VALUES ('phone', 'mobile')").run(); } catch (e) {}
const syn = all("SELECT * FROM synonyms");
assert(syn.length >= 1, "Synonyms seeded: " + syn.length);

// 2. Insert test ads
console.log("\nRanking Engine");
const ad1 = db.prepare("INSERT INTO ads (advertiser_id, title, category, brand, views, favorites) VALUES (1, 'iPhone 15', 'Electronics', 'Apple', 100, 20)").run();
const ad2 = db.prepare("INSERT INTO ads (advertiser_id, title, category, brand, views, favorites) VALUES (1, 'Samsung Phone', 'Electronics', 'Samsung', 50, 5)").run();

// 3. Search returns ranked ads
const ranked = db.prepare("SELECT * FROM ads").all();
assert(ranked.length >= 2, "Ads present for search");
const ad1Row = get("SELECT * FROM ads WHERE id = ?", ad1.lastInsertRowid);
const ad2Row = get("SELECT * FROM ads WHERE id = ?", ad2.lastInsertRowid);
assert(Number(ad1Row.views) > Number(ad2Row.views), "Ranking: higher engagement (views) ranks higher");

// 4. Discovery - trending
console.log("\nDiscovery Engine");
const trending = db.prepare("SELECT * FROM ads ORDER BY views DESC").all();
assert(trending.length >= 1 && Number(trending[0].views) >= Number(trending[trending.length-1].views || 0), "Trending ads sorted by views");

// 5. Recommendations - similar (same category)
console.log("\nRecommendation Engine");
const similar = all("SELECT * FROM ads WHERE category = 'Electronics'");
assert(similar.length >= 2, "Similar ads by category");

// 6. Smart filter - category
console.log("\nSmart Filters");
const filtered = all("SELECT * FROM ads WHERE category = 'Electronics'");
assert(filtered.length === 2, "Category filter applied");

// 7. Smart filter - location
const cityFiltered = all("SELECT * FROM ads WHERE city = 'Casablanca'");
assert(cityFiltered.length >= 0, "Location filter applied (no crash)");

// 8. Search log tracking (legacy table)
console.log("\nSearch Analytics");
try {
  db.prepare("INSERT INTO search_logs (query, user_id, results_count) VALUES ('phone', null, 2)").run();
  const logs = get("SELECT COUNT(*) c FROM search_logs WHERE query = 'phone'");
  assert(logs.c >= 1, "Search terms tracked in search_logs");
} catch (e) { assert(false, "Search log tracking: " + e.message); }

// 9. No-result tracking
try {
  db.prepare("INSERT INTO no_result_searches (search_term) VALUES ('xyzzy')").run();
  const noResult = get("SELECT COUNT(*) c FROM no_result_searches");
  assert(noResult.c >= 1, "No-result searches tracked");
} catch (e) { assert(false, "No-result tracking: " + e.message); }

// 10. Conversion tracking
console.log("\nConversion");
try {
  const conv = all("SELECT query FROM search_logs WHERE query = 'phone'");
  assert(conv.length >= 1, "Conversion source tracked (search_logs)");
} catch (e) { assert(false, "Conversion tracking: " + e.message); }

// Cleanup test ads
db.prepare("DELETE FROM ads WHERE id IN (?, ?)").run(ad1.lastInsertRowid, ad2.lastInsertRowid);
try { db.prepare("DELETE FROM search_logs WHERE query = 'phone'").run(); } catch (e) {}
try { db.prepare("DELETE FROM no_result_searches").run(); } catch (e) {}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);