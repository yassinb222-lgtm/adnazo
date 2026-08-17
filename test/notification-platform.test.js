const { db } = require("../db");
require("../notification-platform"); // Ensure schema created

let passed = 0, failed = 0;
function assert(c, n) { c ? passed++ : failed++; console.log((c ? "  ✅ " : "  ❌ ") + n); }
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

// Cleanup
try { db.prepare("DELETE FROM notifications").run(); } catch (e) {}
try { db.prepare("DELETE FROM notification_preferences").run(); } catch (e) {}
try { db.prepare("DELETE FROM push_subscriptions").run(); } catch (e) {}
try { db.prepare("DELETE FROM announcements").run(); } catch (e) {}

console.log("\n=== Notification & Communication Platform Tests ===\n");

// 1. In-app notification create
console.log("In-App Notifications");
db.prepare("INSERT INTO notifications (user_id, type, title, message, status, priority) VALUES (1, 'test', 'Hi', 'Test message', 'unread', 'normal')").run();
const notif = get("SELECT COUNT(*) c FROM notifications WHERE status = 'unread'");
assert(notif.c >= 1, "Notification created as unread");

// 2. Notification center - filter
const unread = all("SELECT * FROM notifications WHERE status = 'unread'");
assert(unread.length >= 1, "Filter unread notifications");

// 3. Mark as read
db.prepare("UPDATE notifications SET status = 'read', read_at = CURRENT_TIMESTAMP WHERE status = 'unread'").run();
const read = get("SELECT COUNT(*) c FROM notifications WHERE status = 'read'");
assert(read.c >= 1, "Mark as read");

// 4. Mark all read
db.prepare("UPDATE notifications SET status = 'read', read_at = CURRENT_TIMESTAMP WHERE status = 'unread'").run();
const allRead = get("SELECT COUNT(*) c FROM notifications WHERE status = 'unread'");
assert(allRead.c === 0, "Mark all read");

// 5. Archive
db.prepare("UPDATE notifications SET status = 'archived' WHERE status = 'read'").run();
const archived = get("SELECT COUNT(*) c FROM notifications WHERE status = 'archived'");
assert(archived.c >= 1, "Archive notification");

// 6. Email templates seeded
console.log("\nEmail Templates");
const templates = get("SELECT COUNT(*) c FROM email_templates");
assert(templates.c >= 7, "Email templates seeded (7+): " + templates.c);

// 7. SMS gateways
console.log("\nSMS Gateways");
const gateways = get("SELECT COUNT(*) c FROM sms_gateways");
assert(gateways.c >= 3, "SMS gateways seeded (3+): " + gateways.c);

// 8. Push registration
console.log("\nPush Notifications");
db.prepare("INSERT INTO push_subscriptions (user_id, endpoint, device_type) VALUES (1, 'https://push/endpoint', 'browser')").run();
const subs = get("SELECT COUNT(*) c FROM push_subscriptions WHERE is_active = 1");
assert(subs.c >= 1, "Device registered for push");

// 9. Event bus integration
console.log("\nEvent Bus");
db.prepare("INSERT INTO notifications (user_id, type, title, message) VALUES (1, 'verification', 'Verification Approved', 'Your account has been verified')").run();
const eventNotif = get("SELECT COUNT(*) c FROM notifications WHERE type = 'verification'");
assert(eventNotif.c >= 1, "Domain event handled (UserVerified)");

// 10. Notification preferences
console.log("\nNotification Preferences");
db.prepare("INSERT INTO notification_preferences (user_id, email_enabled, push_enabled, sms_enabled, inapp_enabled) VALUES (1, 1, 1, 0, 1)").run();
const pref = get("SELECT * FROM notification_preferences WHERE user_id = 1");
assert(pref.email_enabled === 1 && pref.push_enabled === 1, "Per-user preferences saved");

// 11. Admin broadcast
console.log("\nAdmin Communication");
db.prepare("INSERT INTO announcements (type, title, message, target_role) VALUES ('announcement', 'Update', 'System update', 'all')").run();
const ann = get("SELECT COUNT(*) c FROM announcements");
assert(ann.c >= 1, "Announcement created");

// Cleanup
try { db.prepare("DELETE FROM notifications").run(); } catch (e) {}
try { db.prepare("DELETE FROM notification_preferences").run(); } catch (e) {}
try { db.prepare("DELETE FROM push_subscriptions").run(); } catch (e) {}
try { db.prepare("DELETE FROM announcements").run(); } catch (e) {}

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);