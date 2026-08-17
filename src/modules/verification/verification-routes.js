/* Verification Core Routes Module */
const { Router } = require("express");
const pool = require("../../../db");
const { auth, requireRole } = require("../../middleware/legacy-auth");
const { createVerificationNotification } = require("./verification-helpers");

const router = Router();

// Helper: Create notification (shared)
async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

// POST /api/verification/request - Submit a verification request (v2)
router.post("/verification/request", auth, async (req, res) => {
    try {
        const { verification_type, notes } = req.body;
        if (!verification_type) {
            return res.status(400).json({ message: "verification_type is required" });
        }
        const typeResult = await pool.query(
            "SELECT * FROM verification_types WHERE type_name = $1 AND is_active = true",
            [verification_type]
        );
        if (typeResult.rows.length === 0) {
            return res.status(400).json({ message: "Invalid verification type" });
        }
        const pending = await pool.query(
            "SELECT * FROM verification_requests_v2 WHERE user_id = $1 AND verification_type = $2 AND status = 'pending'",
            [req.user.id, verification_type]
        );
        if (pending.rows.length > 0) {
            return res.status(400).json({ message: "You already have a pending request for this verification type" });
        }
        const result = await pool.query(
            `INSERT INTO verification_requests_v2 (user_id, verification_type, status, notes)
             VALUES ($1, $2, 'pending', $3)
             RETURNING *`,
            [req.user.id, verification_type, notes || null]
        );
        await pool.query(
            "INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'request_submitted', $2, $3)",
            [result.rows[0].id, req.user.id, notes || 'Verification request submitted']
        );
        res.status(201).json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/verification/status - Get verification status (v2)
router.get("/verification/status", auth, async (req, res) => {
    try {
        const requests = await pool.query(
            `SELECT vr.*, vt.display_name as type_display_name
             FROM verification_requests_v2 vr
             JOIN verification_types vt ON vt.type_name = vr.verification_type
             WHERE vr.user_id = $1
             ORDER BY vr.created_at DESC`,
            [req.user.id]
        );
        const documents = await pool.query(
            "SELECT * FROM verification_documents WHERE user_id = $1 ORDER BY created_at DESC",
            [req.user.id]
        );
        res.json({
            requests: requests.rows,
            documents: documents.rows
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/my-verification-status - Legacy verification status endpoint
router.get("/my-verification-status", auth, async (req, res) => {
    try {
        const advertiser = await pool.query(
            "SELECT verified, verification_level, verification_date, verified_brand, company_name FROM advertisers WHERE id = $1",
            [req.user.id]
        );
        if (advertiser.rows.length === 0) {
            return res.status(404).json({ message: "Advertiser not found" });
        }
        const adv = advertiser.rows[0];
        const requestResult = await pool.query(
            `SELECT * FROM verification_requests 
             WHERE advertiser_id = $1 
             ORDER BY created_at DESC 
             LIMIT 1`,
            [req.user.id]
        );
        if (requestResult.rows.length === 0) {
            return res.json({
                verified: adv.verified,
                verificationLevel: adv.verification_level || 'none',
                verificationDate: adv.verification_date,
                verifiedBrand: adv.verified_brand,
                requestStatus: null,
                companyName: adv.company_name
            });
        }
        const request = requestResult.rows[0];
        res.json({
            verified: adv.verified,
            verificationLevel: adv.verification_level || 'basic',
            verificationDate: adv.verification_date,
            verifiedBrand: adv.verified_brand,
            requestStatus: request.status,
            companyName: adv.company_name,
            requestId: request.id,
            rejectionReason: request.rejection_reason,
            requestedDocuments: request.requested_documents,
            createdAt: request.created_at
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/verification/status - Get current verification status (legacy)
router.get("/verification/status", auth, async (req, res) => {
    try {
        const advertiser = await pool.query(
            "SELECT verified, verification_level, verification_date, verified_brand, company_name FROM advertisers WHERE id = $1",
            [req.user.id]
        );
        if (advertiser.rows.length === 0) {
            return res.status(404).json({ message: "Advertiser not found" });
        }
        const adv = advertiser.rows[0];
        const requestResult = await pool.query(
            `SELECT * FROM verification_requests 
             WHERE advertiser_id = $1 
             ORDER BY created_at DESC 
             LIMIT 1`,
            [req.user.id]
        );
        const responseData = {
            verified: adv.verified,
            verificationLevel: adv.verification_level || 'none',
            verificationDate: adv.verification_date,
            verifiedBrand: adv.verified_brand,
            companyName: adv.company_name,
            requestStatus: null,
            requestId: null,
            rejectionReason: null,
            requestedDocuments: null,
            createdAt: null
        };
        if (requestResult.rows.length > 0) {
            const request = requestResult.rows[0];
            responseData.requestStatus = request.status;
            responseData.requestId = request.id;
            responseData.rejectionReason = request.rejection_reason;
            responseData.requestedDocuments = request.requested_documents;
            responseData.createdAt = request.created_at;
            responseData.verificationLevel = request.verification_level || 'basic';
            responseData.adminNotes = request.admin_notes;
        }
        res.json(responseData);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/verification/submit - Submit verification request with documents
router.post("/verification/submit", auth, async (req, res) => {
    try {
        const { company_name, tax_number, national_id, passport_number, verification_level } = req.body;
        if (!company_name) {
            return res.status(400).json({ message: "Company name is required" });
        }
        const level = verification_level || 'basic';
        const validLevels = ['basic', 'business', 'premium'];
        if (!validLevels.includes(level)) {
            return res.status(400).json({ message: "Invalid verification level. Must be: basic, business, or premium" });
        }
        const advertiser = await pool.query(
            "SELECT verified FROM advertisers WHERE id = $1",
            [req.user.id]
        );
        if (advertiser.rows[0].verified) {
            return res.status(400).json({ message: "Account is already verified" });
        }
        const pendingRequest = await pool.query(
            `SELECT * FROM verification_requests 
             WHERE advertiser_id = $1 AND status = 'pending'`,
            [req.user.id]
        );
        if (pendingRequest.rows.length > 0) {
            return res.status(400).json({ message: "You already have a pending verification request" });
        }
        const result = await pool.query(
            `INSERT INTO verification_requests 
             (advertiser_id, company_name, commercial_register, tax_number, national_id, passport_number, 
              company_certificate, document_url, documents, verification_level, status)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending')
             RETURNING *`,
            [
                req.user.id,
                company_name,
                null,
                tax_number || null,
                national_id || null,
                passport_number || null,
                null,
                null,
                JSON.stringify({}),
                level
            ]
        );
        const newRequest = result.rows[0];
        const admins = await pool.query("SELECT id FROM users WHERE role = 'admin'");
        for (const admin of admins.rows) {
            await createNotification(
                admin.id,
                'verification_submitted',
                'New Verification Request',
                `New ${level} verification request from ${company_name}`,
                { requestId: newRequest.id, advertiserId: req.user.id }
            );
        }
        await createVerificationNotification(
            req.user.id,
            newRequest.id,
            'verification_submitted',
            'Verification Request Submitted',
            `Your ${level} verification request has been submitted successfully and is pending review.`
        );
        res.status(201).json({
            message: "Verification request submitted successfully",
            request: newRequest
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/verification-request - Legacy verification request endpoint
router.post("/verification-request", auth, async (req, res) => {
    try {
        const { company_name } = req.body;
        if (!company_name) {
            return res.status(400).json({ message: "Company name is required" });
        }
        const advertiser = await pool.query(
            "SELECT verified FROM advertisers WHERE id = $1",
            [req.user.id]
        );
        if (advertiser.rows[0].verified) {
            return res.status(400).json({ message: "Account is already verified" });
        }
        const pendingRequest = await pool.query(
            `SELECT * FROM verification_requests 
             WHERE advertiser_id = $1 AND status = 'pending'`,
            [req.user.id]
        );
        if (pendingRequest.rows.length > 0) {
            return res.status(400).json({ message: "You already have a pending verification request" });
        }
        const result = await pool.query(
            `INSERT INTO verification_requests 
             (advertiser_id, company_name, commercial_register, tax_number, document_url, documents, verification_level, status)
             VALUES ($1, $2, $3, $4, $5, $6, 'basic', 'pending')
             RETURNING *`,
            [
                req.user.id,
                company_name,
                null,
                null,
                null,
                JSON.stringify({})
            ]
        );
        const admins = await pool.query("SELECT id FROM users WHERE role = 'admin'");
        for (const admin of admins.rows) {
            await createNotification(
                admin.id,
                'verification_request',
                'طلب تحقق جديد',
                `لديك طلب تحقق جديد من ${company_name}`,
                { requestId: result.rows[0].id, advertiserId: req.user.id }
            );
        }
        await createVerificationNotification(
            req.user.id,
            result.rows[0].id,
            'verification_submitted',
            'Verification Request Submitted',
            `Your verification request has been submitted successfully and is pending review.`
        );
        res.status(201).json({
            message: "Verification request submitted successfully",
            request: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/advertisers/verified - Get verified advertisers only
router.get("/advertisers/verified", async (req, res) => {
    try {
        const { level, brand } = req.query;
        let query = `
            SELECT id, company_name, verified, verification_level, verification_date, verified_brand
            FROM advertisers 
            WHERE verified = 1
        `;
        const params = [];
        let paramCount = 0;
        if (level && level !== 'all') {
            paramCount++;
            query += ` AND verification_level = $${paramCount}`;
            params.push(level);
        }
        if (brand === 'true') {
            query += ` AND verified_brand = 1`;
        }
        query += ` ORDER BY verification_date DESC`;
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/brands/verified - Get verified brands only
router.get("/brands/verified", async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT a.id, a.company_name, a.verification_level, a.verification_date
             FROM advertisers a
             WHERE a.verified = 1 AND a.verified_brand = 1
             ORDER BY a.verification_date DESC`
        );
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;