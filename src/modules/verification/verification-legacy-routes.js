/* Gen 1 Legacy Verification Routes */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { upload } = require("../../utils/upload");
const { createNotification } = require("../../utils/notifications");
const { createVerificationNotification } = require("./verification-notifications");
const fs = require("fs");
const path = require("path");

const router = Router();

function saveFile(file, prefix) {
  if (!file) return null;
  const uploadsDir = path.join(__dirname, "..", "..", "..", "uploads", "verification");
  fs.mkdirSync(uploadsDir, { recursive: true });
  const ext = path.extname(file.originalname);
  const filename = prefix + '_' + Date.now() + ext;
  const filepath = path.join(uploadsDir, filename);
  fs.renameSync(file.path, filepath);
  return '/uploads/verification/' + filename;
}

// GET /api/my-verification-status
router.get("/my-verification-status", auth, async (req, res) => {
  try {
    const adv = await pool.query("SELECT verified, verification_level, verification_date, verified_brand, company_name FROM advertisers WHERE id = $1", [req.user.id]);
    if (adv.rows.length === 0) return res.status(404).json({ message: "Advertiser not found" });
    const reqRow = await pool.query("SELECT * FROM verification_requests WHERE advertiser_id = $1 ORDER BY created_at DESC LIMIT 1", [req.user.id]);
    if (reqRow.rows.length === 0) return res.json({ verified: adv.rows[0].verified, verificationLevel: adv.rows[0].verification_level || 'none', verificationDate: adv.rows[0].verification_date, verifiedBrand: adv.rows[0].verified_brand, requestStatus: null, companyName: adv.rows[0].company_name });
    const r = reqRow.rows[0];
    res.json({ verified: adv.rows[0].verified, verificationLevel: adv.rows[0].verification_level || 'basic', verificationDate: adv.rows[0].verification_date, verifiedBrand: adv.rows[0].verified_brand, requestStatus: r.status, companyName: adv.rows[0].company_name, requestId: r.id, rejectionReason: r.rejection_reason, requestedDocuments: r.requested_documents, createdAt: r.created_at });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/verification/submit
router.post("/verification/submit", auth, upload.fields([
  { name: 'commercial_register', maxCount: 1 }, { name: 'tax_certificate', maxCount: 1 },
  { name: 'company_certificate', maxCount: 1 }, { name: 'national_id', maxCount: 1 },
  { name: 'passport', maxCount: 1 }, { name: 'company_logo', maxCount: 1 }
]), async (req, res) => {
  try {
    const { company_name, tax_number, national_id, passport_number, verification_level } = req.body;
    if (!company_name) return res.status(400).json({ message: "Company name is required" });
    const level = verification_level || 'basic';
    if (!['basic','business','premium'].includes(level)) return res.status(400).json({ message: "Invalid verification level" });
    const adv = await pool.query("SELECT verified FROM advertisers WHERE id = $1", [req.user.id]);
    if (adv.rows[0].verified) return res.status(400).json({ message: "Account is already verified" });
    const pending = await pool.query("SELECT * FROM verification_requests WHERE advertiser_id = $1 AND status = 'pending'", [req.user.id]);
    if (pending.rows.length > 0) return res.status(400).json({ message: "You already have a pending verification request" });
    const cr = saveFile(req.files?.commercial_register?.[0], 'commercial_register');
    const tc = saveFile(req.files?.tax_certificate?.[0], 'tax_certificate');
    const cc = saveFile(req.files?.company_certificate?.[0], 'company_certificate');
    const ni = saveFile(req.files?.national_id?.[0], 'national_id');
    const pp = saveFile(req.files?.passport?.[0], 'passport');
    const cl = saveFile(req.files?.company_logo?.[0], 'company_logo');
    if (level === 'basic' && !cr) return res.status(400).json({ message: "Commercial register required" });
    if (level === 'business' && (!cr || !tc)) return res.status(400).json({ message: "Commercial register and tax certificate required" });
    if (level === 'premium' && (!cr || !tc || !cc)) return res.status(400).json({ message: "All three certificates required" });
    const documents = { commercial_register: cr, tax_certificate: tc, company_certificate: cc, national_id: ni, passport: pp, company_logo: cl };
    const result = await pool.query(`INSERT INTO verification_requests (advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number, company_certificate, document_url, documents, verification_level, status) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending') RETURNING *`, [req.user.id, company_name, cr, tax_number||null, national_id||null, passport_number||null, cc, cl||cr, JSON.stringify(documents), level]);
    const admins = await pool.query("SELECT id FROM users WHERE role = 'admin'");
    for (const a of admins.rows) await createNotification(a.id, 'verification_submitted', 'New Verification Request', `New ${level} request from ${company_name}`, { requestId: result.rows[0].id, advertiserId: req.user.id });
    await createVerificationNotification(req.user.id, result.rows[0].id, 'verification_submitted', 'Verification Request Submitted', `Your ${level} request is pending review.`);
    res.status(201).json({ message: "Verification request submitted successfully", request: result.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/verification/notifications
router.get("/verification/notifications", auth, async (req, res) => {
  try {
    const result = await pool.query(`SELECT vn.*, vr.company_name, vr.status as request_status, vr.verification_level FROM verification_notifications vn JOIN verification_requests vr ON vr.id = vn.request_id WHERE vn.user_id = $1 ORDER BY vn.is_read ASC, vn.created_at DESC LIMIT 50`, [req.user.id]);
    res.json({ notifications: result.rows, unreadCount: result.rows.filter(i => !i.is_read).length });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PATCH /api/verification/notifications/:id/read
router.patch("/verification/notifications/:id/read", auth, async (req, res) => {
  try {
    const result = await pool.query("UPDATE verification_notifications SET is_read = 1 WHERE id = $1 AND user_id = $2 RETURNING *", [req.params.id, req.user.id]);
    if (!result.rows.length) return res.status(404).json({ message: "Notification not found" });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/verification/stats
router.get("/verification/stats", auth, requireRole("admin"), async (req, res) => {
  try {
    const stats = await pool.query(`SELECT COUNT(*) FILTER (WHERE status='pending') as pending, COUNT(*) FILTER (WHERE status='approved') as approved, COUNT(*) FILTER (WHERE status='rejected') as rejected, COUNT(*) FILTER (WHERE status='documents_requested') as documents_requested, COUNT(*) as total, COUNT(*) FILTER (WHERE verification_level='basic') as basic, COUNT(*) FILTER (WHERE verification_level='business') as business, COUNT(*) FILTER (WHERE verification_level='premium') as premium FROM verification_requests`);
    const va = await pool.query("SELECT COUNT(*) as count FROM advertisers WHERE verified = 1");
    const vb = await pool.query("SELECT COUNT(*) as count FROM advertisers WHERE verified_brand = 1");
    res.json({ ...stats.rows[0], verifiedAdvertisers: va.rows[0].count, verifiedBrands: vb.rows[0].count });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/admin/verifications
router.get("/admin/verifications", auth, requireRole("admin"), async (req, res) => {
  try {
    const { status, level, page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    let query = "SELECT vr.*, a.company_name as advertiser_name, a.verified as advertiser_verified, a.verification_level as advertiser_verification_level FROM verification_requests vr JOIN advertisers a ON vr.advertiser_id = a.id WHERE 1=1";
    const params = []; let pc = 0;
    if (status && status !== 'all') { pc++; query += ` AND vr.status = $${pc}`; params.push(status); }
    if (level && level !== 'all') { pc++; query += ` AND vr.verification_level = $${pc}`; params.push(level); }
    query += ` ORDER BY vr.created_at DESC LIMIT $${pc+1} OFFSET $${pc+2}`; params.push(parseInt(limit), offset);
    const result = await pool.query(query, params);
    let cq = "SELECT COUNT(*) as total FROM verification_requests vr WHERE 1=1"; const cp = []; let cpc = 0;
    if (status && status !== 'all') { cpc++; cq += ` AND vr.status = $${cpc}`; cp.push(status); }
    if (level && level !== 'all') { cpc++; cq += ` AND vr.verification_level = $${cpc}`; cp.push(level); }
    const count = await pool.query(cq, cp);
    res.json({ requests: result.rows, total: parseInt(count.rows[0].total), page: parseInt(page), totalPages: Math.ceil(parseInt(count.rows[0].total) / parseInt(limit)) });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/verification/:id
router.get("/verification/:id", auth, requireRole("admin"), async (req, res) => {
  try {
    const result = await pool.query("SELECT vr.*, a.company_name as advertiser_name, a.verified as advertiser_verified, a.verification_level as advertiser_verification_level, a.verification_date FROM verification_requests vr JOIN advertisers a ON vr.advertiser_id = a.id WHERE vr.id = $1", [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
    res.json(result.rows[0]);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/verification/approve
router.post("/admin/verification/approve", auth, requireRole("admin"), async (req, res) => {
  try {
    const { requestId, verificationLevel, adminNotes } = req.body;
    if (!requestId) return res.status(400).json({ message: "Request ID is required" });
    const reqRow = await pool.query("SELECT * FROM verification_requests WHERE id = $1", [requestId]);
    if (reqRow.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
    const request = reqRow.rows[0];
    if (request.status === 'approved') return res.status(400).json({ message: "Request is already approved" });
    const level = verificationLevel || request.verification_level || 'basic';
    const updated = await pool.query(`UPDATE verification_requests SET status='approved', admin_notes=$1, verification_level=$2, reviewed_at=CURRENT_TIMESTAMP, reviewed_by=$3 WHERE id=$4 RETURNING *`, [adminNotes||null, level, req.user.id, requestId]);
    await pool.query(`UPDATE advertisers SET verified=1, verification_level=$1, verification_date=CURRENT_TIMESTAMP WHERE id=$2`, [level, request.advertiser_id]);
    await createVerificationNotification(request.advertiser_id, requestId, 'verification_approved', 'Verification Approved!', `You now have the ${level} verification badge.`);
    res.json({ message: "Verification request approved", request: updated.rows[0], verificationLevel: level });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/verification/reject
router.post("/admin/verification/reject", auth, requireRole("admin"), async (req, res) => {
  try {
    const { requestId, rejectionReason, adminNotes } = req.body;
    if (!requestId) return res.status(400).json({ message: "Request ID is required" });
    if (!rejectionReason) return res.status(400).json({ message: "Rejection reason is required" });
    const reqRow = await pool.query("SELECT * FROM verification_requests WHERE id = $1", [requestId]);
    if (reqRow.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
    const request = reqRow.rows[0];
    const updated = await pool.query(`UPDATE verification_requests SET status='rejected', rejection_reason=$1, admin_notes=$2, reviewed_at=CURRENT_TIMESTAMP, reviewed_by=$3 WHERE id=$4 RETURNING *`, [rejectionReason, adminNotes||null, req.user.id, requestId]);
    await createVerificationNotification(request.advertiser_id, requestId, 'verification_rejected', 'Verification Rejected', `Your request was rejected. Reason: ${rejectionReason}`);
    res.json({ message: "Verification request rejected", request: updated.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// POST /api/admin/verification/request-documents
router.post("/admin/verification/request-documents", auth, requireRole("admin"), async (req, res) => {
  try {
    const { requestId, requestedDocuments, adminNotes } = req.body;
    if (!requestId) return res.status(400).json({ message: "Request ID is required" });
    if (!requestedDocuments) return res.status(400).json({ message: "Requested documents required" });
    const reqRow = await pool.query("SELECT * FROM verification_requests WHERE id = $1", [requestId]);
    if (reqRow.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
    const request = reqRow.rows[0];
    const updated = await pool.query(`UPDATE verification_requests SET status='documents_requested', requested_documents=$1, admin_notes=$2, reviewed_at=CURRENT_TIMESTAMP, reviewed_by=$3 WHERE id=$4 RETURNING *`, [requestedDocuments, adminNotes||null, req.user.id, requestId]);
    await createVerificationNotification(request.advertiser_id, requestId, 'documents_requested', 'Additional Documents Required', `Requested: ${requestedDocuments}`);
    res.json({ message: "Document request sent", request: updated.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/advertisers/verified
router.get("/advertisers/verified", async (req, res) => {
  try {
    const { level, brand } = req.query;
    let query = "SELECT id, company_name, verified, verification_level, verification_date, verified_brand FROM advertisers WHERE verified = 1";
    const params = []; let pc = 0;
    if (level && level !== 'all') { pc++; query += ` AND verification_level = $${pc}`; params.push(level); }
    if (brand === 'true') query += " AND verified_brand = 1";
    query += " ORDER BY verification_date DESC";
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// GET /api/brands/verified
router.get("/brands/verified", async (req, res) => {
  try {
    const result = await pool.query("SELECT a.id, a.company_name, a.verification_level, a.verification_date FROM advertisers a WHERE a.verified = 1 AND a.verified_brand = 1 ORDER BY a.verification_date DESC");
    res.json(result.rows);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

// PATCH /api/admin/verification/:id/brand-badge
router.patch("/admin/verification/:id/brand-badge", auth, requireRole("admin"), async (req, res) => {
  try {
    const { verifiedBrand } = req.body;
    const result = await pool.query("UPDATE advertisers SET verified_brand = $1 WHERE id = $2 RETURNING *", [verifiedBrand ? 1 : 0, req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ message: "Advertiser not found" });
    res.json({ message: `Brand badge ${verifiedBrand ? 'enabled' : 'disabled'}`, advertiser: result.rows[0] });
  } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;