/* Gen 2 Verification (verification_requests_v2) */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { upload } = require("../../utils/upload");
const { createNotification } = require("../../utils/notifications");
const fs = require("fs");
const path = require("path");

const router = Router();

router.post("/verification/request", auth, async (req, res) => {
    try {
        const { verification_type, notes } = req.body;
        if (!verification_type) return res.status(400).json({ message: "verification_type is required" });
        const typeResult = await pool.query("SELECT * FROM verification_types WHERE type_name = $1 AND is_active = true", [verification_type]);
        if (typeResult.rows.length === 0) return res.status(400).json({ message: "Invalid verification type" });
        const pending = await pool.query("SELECT * FROM verification_requests_v2 WHERE user_id = $1 AND verification_type = $2 AND status = 'pending'", [req.user.id, verification_type]);
        if (pending.rows.length > 0) return res.status(400).json({ message: "You already have a pending request for this verification type" });
        const result = await pool.query(`INSERT INTO verification_requests_v2 (user_id, verification_type, status, notes) VALUES ($1, $2, 'pending', $3) RETURNING *`, [req.user.id, verification_type, notes || null]);
        await pool.query("INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'request_submitted', $2, $3)", [result.rows[0].id, req.user.id, notes || 'Verification request submitted']);
        res.status(201).json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.post("/verification/upload", auth, upload.fields([
    { name: 'national_id', maxCount: 1 }, { name: 'passport', maxCount: 1 },
    { name: 'business_license', maxCount: 1 }, { name: 'tax_document', maxCount: 1 },
    { name: 'trademark_certificate', maxCount: 1 }
]), async (req, res) => {
    try {
        const { verification_request_id } = req.body;
        if (!verification_request_id) return res.status(400).json({ message: "verification_request_id is required" });
        const requestResult = await pool.query("SELECT * FROM verification_requests_v2 WHERE id = $1 AND user_id = $2", [verification_request_id, req.user.id]);
        if (requestResult.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
        const uploadsDir = path.join(__dirname, "..", "..", "..", "uploads", "verification");
        fs.mkdirSync(uploadsDir, { recursive: true });
        const saveFile = (file, prefix) => {
            if (!file) return null;
            const ext = path.extname(file.originalname);
            const filename = prefix + '_' + Date.now() + ext;
            const filepath = path.join(uploadsDir, filename);
            fs.renameSync(file.path, filepath);
            return '/uploads/verification/' + filename;
        };
        const documents = [];
        const docTypes = ['national_id', 'passport', 'business_license', 'tax_document', 'trademark_certificate'];
        for (const docType of docTypes) {
            const file = req.files?.[docType]?.[0];
            if (file) {
                const url = saveFile(file, docType);
                const docResult = await pool.query(`INSERT INTO verification_documents (verification_request_id, user_id, document_type, document_url, status) VALUES ($1, $2, $3, $4, 'pending') RETURNING *`, [verification_request_id, req.user.id, docType, url]);
                documents.push(docResult.rows[0]);
            }
        }
        if (documents.length === 0) return res.status(400).json({ message: "No documents uploaded" });
        res.status(201).json({ documents });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/verification/status", auth, async (req, res) => {
    try {
        const requests = await pool.query(`SELECT vr.*, vt.display_name as type_display_name FROM verification_requests_v2 vr JOIN verification_types vt ON vt.type_name = vr.verification_type WHERE vr.user_id = $1 ORDER BY vr.created_at DESC`, [req.user.id]);
        const documents = await pool.query("SELECT * FROM verification_documents WHERE user_id = $1 ORDER BY created_at DESC", [req.user.id]);
        res.json({ requests: requests.rows, documents: documents.rows });
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/admin/verification", auth, requireRole("admin"), async (req, res) => {
    try {
        const { status, type } = req.query;
        let query = `SELECT vr.*, u.full_name as user_name, u.email, vt.display_name as type_display_name FROM verification_requests_v2 vr JOIN users u ON u.id = vr.user_id JOIN verification_types vt ON vt.type_name = vr.verification_type WHERE 1=1`;
        const params = []; let paramCount = 0;
        if (status && status !== 'all') { paramCount++; query += ` AND vr.status = $${paramCount}`; params.push(status); }
        if (type && type !== 'all') { paramCount++; query += ` AND vr.verification_type = $${paramCount}`; params.push(type); }
        query += ' ORDER BY vr.created_at DESC';
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/admin/verification/:id/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const { admin_notes } = req.body;
        const result = await pool.query(`UPDATE verification_requests_v2 SET status = 'approved', admin_notes = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *`, [admin_notes || null, req.user.id, req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
        await pool.query("UPDATE verification_documents SET status = 'approved' WHERE verification_request_id = $1", [req.params.id]);
        await pool.query("INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'approve', $2, $3)", [req.params.id, req.user.id, admin_notes || 'Approved by admin']);
        await createNotification(result.rows[0].user_id, 'verification_approved', 'Verification Approved', 'Your verification request has been approved!', { verificationId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/admin/verification/:id/reject", auth, requireRole("admin"), async (req, res) => {
    try {
        const { admin_notes } = req.body;
        if (!admin_notes) return res.status(400).json({ message: "admin_notes (rejection reason) is required" });
        const result = await pool.query(`UPDATE verification_requests_v2 SET status = 'rejected', admin_notes = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING *`, [admin_notes, req.user.id, req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Verification request not found" });
        await pool.query("UPDATE verification_documents SET status = 'rejected' WHERE verification_request_id = $1", [req.params.id]);
        await pool.query("INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'reject', $2, $3)", [req.params.id, req.user.id, admin_notes]);
        await createNotification(result.rows[0].user_id, 'verification_rejected', 'Verification Rejected', 'Your verification request has been rejected. Reason: ' + admin_notes, { verificationId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;