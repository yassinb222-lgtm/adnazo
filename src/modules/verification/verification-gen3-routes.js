/* Gen 3 Advertiser Verification (advertiser_verifications) */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { upload } = require("../../utils/upload");
const { createNotification } = require("../../utils/notifications");
const fs = require("fs");
const path = require("path");

const router = Router();

router.post("/advertiser-verifications", auth, upload.fields([
    { name: 'commercial_registration', maxCount: 1 },
    { name: 'tax_document', maxCount: 1 },
    { name: 'identity_document', maxCount: 1 },
    { name: 'passport_document', maxCount: 1 }
]), async (req, res) => {
    try {
        const { verification_level, notes } = req.body;
        if (!verification_level) return res.status(400).json({ message: "verification_level is required" });
        const saveFile = (file, prefix) => {
            if (!file) return null;
            const uploadsDir = path.join(__dirname, "..", "..", "..", "uploads", "verification");
            fs.mkdirSync(uploadsDir, { recursive: true });
            const ext = path.extname(file.originalname);
            const filename = prefix + '_' + Date.now() + ext;
            const filepath = path.join(uploadsDir, filename);
            fs.renameSync(file.path, filepath);
            return '/uploads/verification/' + filename;
        };
        const commercialReg = saveFile(req.files?.commercial_registration?.[0], 'commercial_registration');
        const taxDoc = saveFile(req.files?.tax_document?.[0], 'tax_document');
        const identityDoc = saveFile(req.files?.identity_document?.[0], 'identity_document');
        const passportDoc = saveFile(req.files?.passport_document?.[0], 'passport_document');
        const result = await pool.query(`INSERT INTO advertiser_verifications (user_id, verification_level, status, commercial_registration, tax_document, identity_document, passport_document, notes) VALUES ($1, $2, 'pending', $3, $4, $5, $6, $7) RETURNING *`, [req.user.id, verification_level, commercialReg, taxDoc, identityDoc, passportDoc, notes || null]);
        const admins = await pool.query("SELECT id FROM users WHERE role = 'admin'");
        for (const admin of admins.rows) {
            await createNotification(admin.id, 'advertiser_verification', 'New Verification Request', 'New verification request submitted', { verificationId: result.rows[0].id });
        }
        res.status(201).json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/advertiser-verifications", auth, async (req, res) => {
    try {
        let query, params;
        if (req.user.role === 'admin') {
            query = "SELECT av.*, u.full_name as user_name FROM advertiser_verifications av LEFT JOIN users u ON u.id = av.user_id ORDER BY av.created_at DESC";
            params = [];
        } else {
            query = "SELECT * FROM advertiser_verifications WHERE user_id = $1 ORDER BY created_at DESC";
            params = [req.user.id];
        }
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.get("/advertiser-verifications/:id", auth, async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM advertiser_verifications WHERE id = $1", [req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Verification not found" });
        const verification = result.rows[0];
        if (req.user.role !== 'admin' && verification.user_id !== req.user.id) return res.status(403).json({ message: "Forbidden" });
        res.json(verification);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/advertiser-verifications/:id/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const { notes } = req.body;
        const result = await pool.query("UPDATE advertiser_verifications SET status = 'approved', verified_at = CURRENT_TIMESTAMP, notes = $1 WHERE id = $2 RETURNING *", [notes || null, req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Verification not found" });
        await pool.query("INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'approve', $2, $3)", [req.params.id, req.user.id, notes || 'Approved by admin']);
        await createNotification(result.rows[0].user_id, 'verification_approved', 'Verification Approved', 'Your verification has been approved!', { verificationId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

router.patch("/advertiser-verifications/:id/reject", auth, requireRole("admin"), async (req, res) => {
    try {
        const { notes } = req.body;
        const result = await pool.query("UPDATE advertiser_verifications SET status = 'rejected', notes = $1 WHERE id = $2 RETURNING *", [notes || 'Rejected by admin', req.params.id]);
        if (result.rows.length === 0) return res.status(404).json({ message: "Verification not found" });
        await pool.query("INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'reject', $2, $3)", [req.params.id, req.user.id, notes || 'Rejected by admin']);
        await createNotification(result.rows[0].user_id, 'verification_rejected', 'Verification Rejected', 'Your verification has been rejected. Reason: ' + (notes || 'Rejected by admin'), { verificationId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) { res.status(500).json({ error: err.message }); }
});

module.exports = router;