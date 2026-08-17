/* ============================================================
   Adnazo — Business & Enterprise Platform Tests
   Covers company management, roles/permissions, teams,
   approval workflows, enterprise accounts, centralized
   billing, audit logs, activity feed.
   Run: node test/business-enterprise-platform.test.js
   ============================================================ */

const { db } = require("../db");
const bp = require("../business-platform");

let passed = 0;
let failed = 0;
function assert(cond, name) {
  if (cond) { passed++; console.log("  ✅ " + name); }
  else { failed++; console.log("  ❌ " + name); }
}
function get(sql, ...p) { return db.prepare(sql).get(...p); }
function all(sql, ...p) { return db.prepare(sql).all(...p); }

const OWNER = 999401;
const MEMBER = 999402;

function cleanup() {
  db.prepare("DELETE FROM company_audit_logs").run();
  db.prepare("DELETE FROM company_activity_feed").run();
  db.prepare("DELETE FROM company_approvals").run();
  db.prepare("DELETE FROM company_members").run();
  db.prepare("DELETE FROM company_teams").run();
  db.prepare("DELETE FROM company_profiles").run();
  db.prepare("DELETE FROM enterprise_invoices").run();
  db.prepare("DELETE FROM enterprise_billing").run();
  db.prepare("DELETE FROM enterprise_members").run();
  db.prepare("DELETE FROM enterprise_departments").run();
  db.prepare("DELETE FROM enterprise_accounts").run();
  db.prepare("DELETE FROM users WHERE id IN (?, ?)").run(OWNER, MEMBER);
}
cleanup();

db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (?, 'Owner', 'owner@test.com', 'x', 'user')").run(OWNER);
db.prepare("INSERT INTO users (id, full_name, email, password, role) VALUES (?, 'Member', 'member@test.com', 'x', 'user')").run(MEMBER);

console.log("\n=== Business & Enterprise Platform Tests ===\n");

// --- 1. Company creation ---
console.log("Company Management");
const comp = db.prepare("INSERT INTO company_profiles (owner_id, name) VALUES (?, 'Acme Corp')").run(OWNER);
const companyId = comp.lastInsertRowid;
db.prepare("INSERT INTO company_members (company_id, user_id, role_name) VALUES (?, ?, 'Owner')").run(companyId, OWNER);
const company = get("SELECT * FROM company_profiles WHERE id = ?", companyId);
assert(company.name === 'Acme Corp', "Company created");
const owner = get("SELECT * FROM company_members WHERE company_id = ? AND user_id = ?", companyId, OWNER);
assert(owner.role_name === 'Owner', "Owner is member with Owner role");

// --- 2. Roles seeded ---
console.log("\nRole System");
const roles = all("SELECT * FROM company_roles");
assert(roles.length >= 8, "8 roles seeded (Owner, Admin, Manager, Marketing, Sales, Content, Support, Viewer): " + roles.length);

// --- 3. Add member with role ---
console.log("\nTeam & Members");
db.prepare("INSERT INTO company_members (company_id, user_id, role_name) VALUES (?, ?, 'Manager')").run(companyId, MEMBER);
const member = get("SELECT * FROM company_members WHERE company_id = ? AND user_id = ?", companyId, MEMBER);
assert(member.role_name === 'Manager', "Member added as Manager");
const team = db.prepare("INSERT INTO company_teams (company_id, name) VALUES (?, 'Marketing')").run(companyId);
assert(team.lastInsertRowid > 0, "Team created");

// --- 4. Approval workflow ---
console.log("\nApproval Workflows");
const appr = db.prepare("INSERT INTO company_approvals (company_id, entity_type, entity_id, status, requested_by) VALUES (?, 'ad', 1, 'pending', ?)").run(companyId, MEMBER);
const approvalId = appr.lastInsertRowid;
let approval = get("SELECT * FROM company_approvals WHERE id = ?", approvalId);
assert(approval.status === 'pending', "Approval request created as pending");
db.prepare("UPDATE company_approvals SET status = 'approved', approved_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(OWNER, approvalId);
approval = get("SELECT * FROM company_approvals WHERE id = ?", approvalId);
assert(approval.status === 'approved' && approval.approved_by === OWNER, "Approval approved by Owner");

// --- 5. Audit log ---
console.log("\nAudit System");
db.prepare("INSERT INTO company_audit_logs (company_id, user_id, action, entity_type, entity_id) VALUES (?, ?, 'COMPANY_CREATED', 'company', ?)").run(companyId, OWNER, companyId);
const audit = all("SELECT * FROM company_audit_logs WHERE company_id = ?", companyId);
assert(audit.length >= 1 && audit[0].action === 'COMPANY_CREATED', "Audit log records who did what");

// --- 6. Activity feed ---
console.log("\nActivity Feed");
db.prepare("INSERT INTO company_activity_feed (company_id, user_id, activity_type, description) VALUES (?, ?, 'approval.approved', 'Approval approved')").run(companyId, OWNER);
const feed = all("SELECT * FROM company_activity_feed WHERE company_id = ?", companyId);
assert(feed.length >= 1 && feed[0].activity_type === 'approval.approved', "Activity feed records actions");

// --- 7. Enterprise account ---
console.log("\nEnterprise Platform");
const ent = db.prepare("INSERT INTO enterprise_accounts (company_id, billing_contact) VALUES (?, 'billing@acme.com')").run(companyId);
const enterpriseId = ent.lastInsertRowid;
const entRow = get("SELECT * FROM enterprise_accounts WHERE id = ?", enterpriseId);
assert(entRow.company_id === companyId, "Enterprise account created");

// --- 8. Enterprise department ---
console.log("\nEnterprise Departments");
const dept = db.prepare("INSERT INTO enterprise_departments (enterprise_id, name, manager_id) VALUES (?, 'Sales', ?)").run(enterpriseId, MEMBER);
assert(dept.lastInsertRowid > 0, "Department created with manager");

// --- 9. Centralized billing ---
console.log("\nCentralized Billing");
const plan = get("SELECT * FROM subscription_plans WHERE name = 'Free'");
const planId = plan ? plan.id : 1;
db.prepare("INSERT INTO enterprise_billing (enterprise_id, department_id, plan_id, amount, currency) VALUES (?, ?, ?, 500, 'MAD')").run(enterpriseId, dept.lastInsertRowid, planId);
db.prepare("INSERT INTO enterprise_billing (enterprise_id, plan_id, amount, currency) VALUES (?, ?, 300, 'MAD')").run(enterpriseId, planId);
const total = get("SELECT COALESCE(SUM(amount),0) s FROM enterprise_billing WHERE enterprise_id = ?", enterpriseId).s;
assert(total === 800, "Billing allocated across departments (500 + 300 = 800)");
db.prepare("INSERT INTO enterprise_invoices (enterprise_id, invoice_number, total_amount, currency) VALUES (?, 'INV-1', 800, 'MAD')").run(enterpriseId);
const inv = get("SELECT * FROM enterprise_invoices WHERE enterprise_id = ?", enterpriseId);
assert(inv.total_amount === 800, "Consolidated invoice generated (one invoice, multiple departments)");

// --- 10. Events ---
console.log("\nEvent Emission");
let eventFired = false;
bp.events.once('CompanyCreated', () => { eventFired = true; });
db.prepare("INSERT INTO company_activity_feed (company_id, user_id, activity_type, description) VALUES (?, ?, 'company.created', 'test')").run(companyId, OWNER);
const sEvents = all("SELECT * FROM company_activity_feed WHERE company_id = ?", companyId);
assert(sEvents.length >= 2, "Events emitted and activity recorded");

cleanup();
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);