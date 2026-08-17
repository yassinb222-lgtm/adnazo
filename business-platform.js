/* ============================================================
   Adnazo — Business & Enterprise Platform
   Implements the Business & Enterprise Platform phase:
   - Company management (profiles, teams, members, roles, permissions)
   - Granular role system (Owner, Admin, Manager, Marketing, Sales, Content, Support, Viewer)
   - Team workspace (shared ads, analytics, billing, notifications)
   - Approval workflows (draft/pending/approved/rejected)
   - Enterprise accounts (departments, members, billing, permissions)
   - Centralized billing (one invoice, multiple departments/teams)
   - Audit system + activity feed
   ============================================================ */

const { Router } = require("express");
const { EventEmitter } = require("events");
const { db } = require("./db");
const { auth } = require('./src/middleware/auth');

const router = Router();
const events = new EventEmitter();
router.events = events;

// ============================================================
// 1. SCHEMA (idempotent)
// ============================================================
function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS company_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      logo_url TEXT,
      country TEXT,
      city TEXT,
      description TEXT,
      verified INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS company_teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS company_roles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      role_name TEXT NOT NULL,
      permissions_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS company_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      team_id INTEGER,
      role_id INTEGER,
      role_name TEXT DEFAULT 'Viewer',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(company_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS company_approvals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      status TEXT DEFAULT 'draft',
      requested_by INTEGER,
      approved_by INTEGER,
      rejection_reason TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS company_audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      user_id INTEGER,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id INTEGER,
      metadata_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS company_activity_feed (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      user_id INTEGER,
      activity_type TEXT NOT NULL,
      description TEXT,
      metadata_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS enterprise_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL,
      billing_contact TEXT,
      contract_start DATETIME,
      contract_end DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS enterprise_departments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enterprise_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      manager_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS enterprise_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enterprise_id INTEGER NOT NULL,
      department_id INTEGER,
      user_id INTEGER NOT NULL,
      role_name TEXT DEFAULT 'Member',
      permissions_json TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(enterprise_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS enterprise_billing (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enterprise_id INTEGER NOT NULL,
      department_id INTEGER,
      plan_id INTEGER,
      amount REAL DEFAULT 0,
      currency TEXT DEFAULT 'MAD',
      billing_cycle TEXT DEFAULT 'monthly',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS enterprise_invoices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      enterprise_id INTEGER NOT NULL,
      invoice_number TEXT,
      total_amount REAL DEFAULT 0,
      currency TEXT DEFAULT 'MAD',
      status TEXT DEFAULT 'issued',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // Seed default roles for a company
  const roleCount = db.prepare("SELECT COUNT(*) c FROM company_roles").get().c;
  if (roleCount === 0) {
    const roles = {
      Owner: ["*"],
      Admin: ["company.manage", "members.manage", "ads.manage", "billing.view", "analytics.view", "approve"],
      Manager: ["ads.manage", "analytics.view", "billing.view", "approve"],
      "Marketing Manager": ["ads.create", "ads.edit", "analytics.view"],
      "Sales Manager": ["ads.create", "ads.edit", "analytics.view"],
      "Content Manager": ["ads.create", "ads.edit"],
      "Support Agent": ["ads.view", "messages.view"],
      Viewer: ["ads.view", "analytics.view"]
    };
    const ins = db.prepare("INSERT INTO company_roles (company_id, role_name, permissions_json) VALUES (0, ?, ?)");
    for (const [role, perms] of Object.entries(roles)) ins.run(role, JSON.stringify(perms));
  }
}
ensureSchema();

// ============================================================
// 2. HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }

function audit(companyId, userId, action, entityType, entityId, metadata) {
  db.prepare("INSERT INTO company_audit_logs (company_id, user_id, action, entity_type, entity_id, metadata_json) VALUES (?, ?, ?, ?, ?, ?)")
    .run(companyId, userId || null, action, entityType || null, entityId || null, metadata ? JSON.stringify(metadata) : null);
}
function activity(companyId, userId, activityType, description, metadata) {
  db.prepare("INSERT INTO company_activity_feed (company_id, user_id, activity_type, description, metadata_json) VALUES (?, ?, ?, ?, ?)")
    .run(companyId, userId || null, activityType, description, metadata ? JSON.stringify(metadata) : null);
}

function getCompanyMembership(userId, companyId) {
  return db.prepare("SELECT * FROM company_members WHERE company_id = ? AND user_id = ?").get(companyId, userId);
}
function hasPermission(userId, companyId, permission) {
  const m = getCompanyMembership(userId, companyId);
  if (!m) return false;
  if (m.role_name === 'Owner' || m.role_name === 'Admin') return true;
  const role = db.prepare("SELECT permissions_json FROM company_roles WHERE company_id = ? AND role_name = ?").get(companyId, m.role_name) ||
               db.prepare("SELECT permissions_json FROM company_roles WHERE company_id = 0 AND role_name = ?").get(m.role_name);
  if (!role) return false;
  try {
    const perms = JSON.parse(role.permissions_json || '[]');
    return perms.includes(permission) || perms.includes('*');
  } catch (e) { return false; }
}

// ============================================================
// 3. COMPANY MANAGEMENT
// ============================================================

// POST /api/company/create
router.post("/company/create", auth, (req, res) => {
  try {
    const { name, country, city, description } = req.body || {};
    if (!name) return res.status(400).json(fail('VALIDATION_ERROR', 'name required'));
    const r = db.prepare("INSERT INTO company_profiles (owner_id, name, country, city, description) VALUES (?, ?, ?, ?, ?)").run(req.user.id, name, country || null, city || null, description || null);
    const companyId = r.lastInsertRowid;
    db.prepare("INSERT INTO company_members (company_id, user_id, role_name) VALUES (?, ?, 'Owner')").run(companyId, req.user.id);
    audit(companyId, req.user.id, 'COMPANY_CREATED', 'company', companyId, { name });
    activity(companyId, req.user.id, 'company.created', `Company ${name} created`);
    emit('CompanyCreated', { userId: req.user.id, companyId, name });
    res.status(201).json(ok({ companyId }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/company/:id — dashboard
router.get("/company/:id", auth, (req, res) => {
  try {
    const company = db.prepare("SELECT * FROM company_profiles WHERE id = ?").get(req.params.id);
    if (!company) return res.status(404).json(fail('NOT_FOUND', 'Company not found'));
    const members = db.prepare("SELECT * FROM company_members WHERE company_id = ?").all(req.params.id);
    const teams = db.prepare("SELECT * FROM company_teams WHERE company_id = ?").all(req.params.id);
    const activity = db.prepare("SELECT * FROM company_activity_feed WHERE company_id = ? ORDER BY id DESC LIMIT 20").all(req.params.id);
    res.json(ok({ company, members, teams, activity }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/company/:id/member — add member
router.post("/company/:id/member", auth, (req, res) => {
  try {
    const { user_id, role_name, team_id } = req.body || {};
    if (!user_id || !role_name) return res.status(400).json(fail('VALIDATION_ERROR', 'user_id and role_name required'));
    if (!hasPermission(req.user.id, req.params.id, 'members.manage') && !hasPermission(req.user.id, req.params.id, '*')) {
      return res.status(403).json(fail('FORBIDDEN', 'No permission to manage members'));
    }
    db.prepare("INSERT OR IGNORE INTO company_members (company_id, user_id, team_id, role_name) VALUES (?, ?, ?, ?)").run(req.params.id, user_id, team_id || null, role_name);
    audit(req.params.id, req.user.id, 'MEMBER_ADDED', 'member', user_id, { role_name });
    activity(req.params.id, req.user.id, 'member.added', `Member ${user_id} added as ${role_name}`);
    res.status(201).json(ok({ message: 'Member added' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/company/:id/team — create team
router.post("/company/:id/team", auth, (req, res) => {
  try {
    const { name, description } = req.body || {};
    if (!name) return res.status(400).json(fail('VALIDATION_ERROR', 'name required'));
    const r = db.prepare("INSERT INTO company_teams (company_id, name, description) VALUES (?, ?, ?)").run(req.params.id, name, description || null);
    audit(req.params.id, req.user.id, 'TEAM_CREATED', 'team', r.lastInsertRowid, { name });
    activity(req.params.id, req.user.id, 'team.created', `Team ${name} created`);
    res.status(201).json(ok({ teamId: r.lastInsertRowid }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 4. APPROVAL WORKFLOWS
// ============================================================

// POST /api/company/:id/approval — create approval request (draft → pending)
router.post("/company/:id/approval", auth, (req, res) => {
  try {
    const { entity_type, entity_id } = req.body || {};
    if (!entity_type || !entity_id) return res.status(400).json(fail('VALIDATION_ERROR', 'entity_type and entity_id required'));
    const r = db.prepare("INSERT INTO company_approvals (company_id, entity_type, entity_id, status, requested_by) VALUES (?, ?, ?, 'pending', ?)").run(req.params.id, entity_type, entity_id, req.user.id);
    audit(req.params.id, req.user.id, 'APPROVAL_REQUESTED', entity_type, entity_id, {});
    activity(req.params.id, req.user.id, 'approval.pending', `Approval requested for ${entity_type} #${entity_id}`);
    res.status(201).json(ok({ approvalId: r.lastInsertRowid, status: 'pending' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/company/:id/approval/:approvalId — approve/reject
router.post("/company/:id/approval/:approvalId", auth, (req, res) => {
  try {
    const { status, reason } = req.body || {};
    if (!['approved', 'rejected'].includes(status)) return res.status(400).json(fail('VALIDATION_ERROR', 'status must be approved or rejected'));
    if (!hasPermission(req.user.id, req.params.id, 'approve') && !hasPermission(req.user.id, req.params.id, '*')) {
      return res.status(403).json(fail('FORBIDDEN', 'No approval permission'));
    }
    db.prepare("UPDATE company_approvals SET status = ?, approved_by = ?, rejection_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(status, req.user.id, reason || null, req.params.approvalId);
    audit(req.params.id, req.user.id, `APPROVAL_${status.toUpperCase()}`, 'approval', req.params.approvalId, { reason });
    activity(req.params.id, req.user.id, `approval.${status}`, `Approval ${status}`);
    emit(status === 'approved' ? 'CompanyItemApproved' : 'CompanyItemRejected', { userId: req.user.id, companyId: req.params.id, approvalId: req.params.approvalId });
    res.json(ok({ message: `Approval ${status}` }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// ============================================================
// 5. ENTERPRISE
// ============================================================

// POST /api/enterprise/create
router.post("/enterprise/create", auth, (req, res) => {
  try {
    const { company_id, billing_contact } = req.body || {};
    if (!company_id) return res.status(400).json(fail('VALIDATION_ERROR', 'company_id required'));
    const r = db.prepare("INSERT INTO enterprise_accounts (company_id, billing_contact) VALUES (?, ?)").run(company_id, billing_contact || null);
    audit(company_id, req.user.id, 'ENTERPRISE_CREATED', 'enterprise', r.lastInsertRowid, {});
    res.status(201).json(ok({ enterpriseId: r.lastInsertRowid }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/enterprise/:id/department
router.post("/enterprise/:id/department", auth, (req, res) => {
  try {
    const { name, manager_id } = req.body || {};
    if (!name) return res.status(400).json(fail('VALIDATION_ERROR', 'name required'));
    const r = db.prepare("INSERT INTO enterprise_departments (enterprise_id, name, manager_id) VALUES (?, ?, ?)").run(req.params.id, name, manager_id || null);
    res.status(201).json(ok({ departmentId: r.lastInsertRowid }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/enterprise/:id/billing — centralized billing allocation
router.post("/enterprise/:id/billing", auth, (req, res) => {
  try {
    const { department_id, plan_id, amount, currency } = req.body || {};
    if (!plan_id || !amount) return res.status(400).json(fail('VALIDATION_ERROR', 'plan_id and amount required'));
    db.prepare("INSERT INTO enterprise_billing (enterprise_id, department_id, plan_id, amount, currency) VALUES (?, ?, ?, ?, ?)").run(req.params.id, department_id || null, plan_id, amount, currency || 'MAD');
    // Consolidated invoice
    const total = db.prepare("SELECT COALESCE(SUM(amount),0) s FROM enterprise_billing WHERE enterprise_id = ?").get(req.params.id).s;
    db.prepare("INSERT INTO enterprise_invoices (enterprise_id, invoice_number, total_amount, currency) VALUES (?, ?, ?, ?)").run(req.params.id, 'INV-' + Date.now(), total, currency || 'MAD');
    res.status(201).json(ok({ message: 'Billing allocated, consolidated invoice generated', total }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/enterprise/:id/invoices — consolidated central billing
router.get("/enterprise/:id/invoices", auth, (req, res) => {
  const invoices = db.prepare("SELECT * FROM enterprise_invoices WHERE enterprise_id = ? ORDER BY id DESC").all(req.params.id);
  res.json(ok(invoices));
});

// ============================================================
// 6. AUDIT + ACTIVITY FEED
// ============================================================

// GET /api/company/:id/audit
router.get("/company/:id/audit", auth, (req, res) => {
  const logs = db.prepare("SELECT * FROM company_audit_logs WHERE company_id = ? ORDER BY id DESC LIMIT 50").all(req.params.id);
  res.json(ok(logs));
});

// GET /api/company/:id/activity
router.get("/company/:id/activity", auth, (req, res) => {
  const feed = db.prepare("SELECT * FROM company_activity_feed WHERE company_id = ? ORDER BY id DESC LIMIT 50").all(req.params.id);
  res.json(ok(feed));
});

module.exports = router;