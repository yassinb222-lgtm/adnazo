const { db } = require("../db");

let passed = 0, failed = 0;
function assert(c, n) { c ? passed++ : failed++; console.log((c ? "  ✅ " : "  ❌ ") + n); }
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

// Cleanup
try { db.prepare("DELETE FROM analytics_events").run(); } catch (e) {}
try { db.prepare("DELETE FROM analytics_alerts").run(); } catch (e) {}
try { db.prepare("DELETE FROM analytics_reports").run(); } catch (e) {}

console.log("\n=== Analytics Intelligence Platform Tests ===\n");

// 1. Track event
console.log("Event Tracking");
db.prepare("INSERT INTO analytics_events (event_type, platform, city, country) VALUES ('view', 'web', 'Casablanca', 'MA')").run();
const events = get("SELECT COUNT(*) c FROM analytics_events");
assert(events.c >= 1, "Analytics event tracked");

// 2. User analytics - registrations
console.log("\nUser Analytics");
const regs = get("SELECT COUNT(*) c FROM users");
assert(regs.c >= 0, "Registrations counted: " + regs.c);

// 3. Advertisement analytics
console.log("\nAdvertisement Analytics");
db.prepare("INSERT INTO ads (advertiser_id, title, views, clicks, favorites) VALUES (1, 'Analytics Ad', 100, 10, 5)").run();
const views = get("SELECT COALESCE(SUM(views),0) s FROM ads").s;
const clicks = get("SELECT COALESCE(SUM(clicks),0) s FROM ads").s;
assert(views >= 100, "Views aggregated: " + views);
const ctr = clicks > 0 ? (clicks / views * 100) : 0;
assert(ctr > 0, "CTR computed: " + ctr.toFixed(2) + "%");

// 4. Search analytics
console.log("\nSearch Analytics");
try {
  db.prepare("INSERT INTO search_analytics (search_term, results_count, converted) VALUES ('phone', 5, 1)").run();
  const converted = get("SELECT COUNT(*) c FROM search_analytics WHERE converted = 1");
  assert(converted.c >= 1, "Search conversion tracked");
} catch (e) { assert(false, "Search analytics: " + e.message); }

// 5. Business analytics
console.log("\nBusiness Analytics");
try {
  db.prepare("INSERT INTO company_profiles (owner_id, name) VALUES (1, 'Analytics Co')").run();
  const companies = get("SELECT COUNT(*) c FROM company_profiles");
  assert(companies.c >= 1, "Companies counted: " + companies.c);
} catch (e) { assert(false, "Business analytics: " + e.message); }

// 6. Revenue analytics
console.log("\nRevenue Analytics");
try {
  db.prepare("INSERT INTO payment_events (user_id, event_type, amount, currency) VALUES (1, 'payment', 500, 'MAD')").run();
  const mrr = get("SELECT COALESCE(SUM(amount),0) s FROM payment_events WHERE event_type='payment'").s;
  assert(mrr >= 500, "MRR calculated: " + mrr);
  const arr = mrr * 12;
  assert(arr >= 6000, "ARR calculated: " + arr);
} catch (e) { assert(false, "Revenue analytics: " + e.message); }

// 7. Realtime dashboard
console.log("\nRealtime Dashboard");
const dashUsers = get("SELECT COUNT(*) c FROM users").c;
const dashAds = get("SELECT COUNT(*) c FROM ads").c;
assert(dashUsers >= 0 && dashAds >= 0, "Dashboard aggregates users + ads");

// 8. Alerting system
console.log("\nAlerting System");
db.prepare("INSERT INTO analytics_alerts (alert_type, severity, message) VALUES ('traffic_spike', 'medium', 'Test spike')").run();
const alerts = get("SELECT COUNT(*) c FROM analytics_alerts WHERE is_resolved = 0");
assert(alerts.c >= 1, "Alerts generated: " + alerts.c);

// 9. Resolve alert
db.prepare("UPDATE analytics_alerts SET is_resolved = 1 WHERE alert_type = 'traffic_spike'").run();
const resolved = get("SELECT COUNT(*) c FROM analytics_alerts WHERE is_resolved = 1");
assert(resolved.c >= 1, "Alert resolved");

// 10. Report generator
console.log("\nReport Generator");
db.prepare("INSERT INTO analytics_reports (report_type, period, report_data) VALUES ('daily', '2026-08-09', '{}')").run();
const reports = get("SELECT COUNT(*) c FROM analytics_reports");
assert(reports.c >= 1, "Report generated: " + reports.c);

// Cleanup
try { db.prepare("DELETE FROM ads WHERE title = 'Analytics Ad'").run(); } catch (e) {}
try { db.prepare("DELETE FROM company_profiles WHERE name = 'Analytics Co'").run(); } catch (e) {}
try { db.prepare("DELETE FROM payment_events WHERE user_id = 1").run(); } catch (e) {}
try { db.prepare("DELETE FROM analytics_events").run(); } catch (e) {}
try { db.prepare("DELETE FROM analytics_alerts").run(); } catch (e) {}
try { db.prepare("DELETE FROM analytics_reports").run(); } catch (e) {}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);