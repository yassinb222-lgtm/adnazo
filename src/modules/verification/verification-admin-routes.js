/* Verification Admin Routes Module */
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

// GET /api/admin/verification - Get all verification requests (admin, v2)
router.get("/admin/verification", auth, requireRole("admin"), async (req, res) => {
    try {
        const { status, type } = req.query;
        let query = `
            SELECT vr.*, u.full_name as user_name, u.email,
                   vt.display_name as type_display_name
            FROM verification_requests_v2 vr
            JOIN users u ON u.id = vr.user_id
            JOIN verification_types vt ON vt.type_name = vr.verification_type
            WHERE 1=1
        `;
        const params = [];
        let paramCount = 0;
        if (status && status !== 'all') {
            paramCount++;
            query += ` AND vr.status = $${paramCount}`;
            params.push(status);
        }
        if (type && type !== 'all') {
            paramCount++;
            query += ` AND vr.verification_type = $${paramCount}`;
            params.push(type);
        }
        query += ' ORDER BY vr.created_at DESC';
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/verification/:id/approve - Approve verification request (admin, v2)
router.patch("/admin/verification/:id/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const { admin_notes } = req.body;
        const result = await pool.query(
            `UPDATE verification_requests_v2
             SET status = 'approved', admin_notes = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING *`,
            [admin_notes || null, req.user.id, req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        await pool.query(
            "UPDATE verification_documents SET status = 'approved' WHERE verification_request_id = $1",
            [req.params.id]
        );
        await pool.query(
            "INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'approve', $2, $3)",
            [req.params.id, req.user.id, admin_notes || 'Approved by admin']
        );
        await createNotification(result.rows[0].user_id, 'verification_approved', 'Verification Approved', 'Your verification request has been approved!', { verificationId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/verification/:id/reject - Reject verification request (admin, v2)
router.patch("/admin/verification/:id/reject", auth, requireRole("admin"), async (req, res) => {
    try {
        const { admin_notes } = req.body;
        if (!admin_notes) {
            return res.status(400).json({ message: "admin_notes (rejection reason) is required" });
        }
        const result = await pool.query(
            `UPDATE verification_requests_v2
             SET status = 'rejected', admin_notes = $1, reviewed_by = $2, reviewed_at = CURRENT_TIMESTAMP
             WHERE id = $3
             RETURNING *`,
            [admin_notes, req.user.id, req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        await pool.query(
            "UPDATE verification_documents SET status = 'rejected' WHERE verification_request_id = $1",
            [req.params.id]
        );
        await pool.query(
            "INSERT INTO verification_logs (verification_id, action, admin_id, notes) VALUES ($1, 'reject', $2, $3)",
            [req.params.id, req.user.id, admin_notes]
        );
        await createNotification(result.rows[0].user_id, 'verification_rejected', 'Verification Rejected', 'Your verification request has been rejected. Reason: ' + admin_notes, { verificationId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/verification/stats - Get verification statistics (admin)
router.get("/verification/stats", auth, requireRole("admin"), async (req, res) => {
    try {
        const statsResult = await pool.query(
            `SELECT 
                COUNT(*) FILTER (WHERE status = 'pending') as pending,
                COUNT(*) FILTER (WHERE status = 'approved') as approved,
                COUNT(*) FILTER (WHERE status = 'rejected') as rejected,
                COUNT(*) FILTER (WHERE status = 'documents_requested') as documents_requested,
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE verification_level = 'basic') as basic,
                COUNT(*) FILTER (WHERE verification_level = 'business') as business,
                COUNT(*) FILTER (WHERE verification_level = 'premium') as premium
             FROM verification_requests`
        );
        const verifiedAdvertisers = await pool.query(
            "SELECT COUNT(*) as count FROM advertisers WHERE verified = 1"
        );
        const verifiedBrands = await pool.query(
            "SELECT COUNT(*) as count FROM advertisers WHERE verified_brand = 1"
        );
        res.json({
            ...statsResult.rows[0],
            verifiedAdvertisers: verifiedAdvertisers.rows[0].count,
            verifiedBrands: verifiedBrands.rows[0].count
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/verifications - Get all verification requests (admin, paginated)
router.get("/admin/verifications", auth, requireRole("admin"), async (req, res) => {
    try {
        const { status, level, page = 1, limit = 20 } = req.query;
        const offset = (parseInt(page) - 1) * parseInt(limit);
        let query = `
            SELECT vr.*, a.company_name as advertiser_name, a.verified as advertiser_verified,
                   a.verification_level as advertiser_verification_level
            FROM verification_requests vr
            JOIN advertisers a ON vr.advertiser_id = a.id
            WHERE 1=1
        `;
        const params = [];
        let paramCount = 0;
        if (status && status !== 'all') {
            paramCount++;
            query += ` AND vr.status = $${paramCount}`;
            params.push(status);
        }
        if (level && level !== 'all') {
            paramCount++;
            query += ` AND vr.verification_level = $${paramCount}`;
            params.push(level);
        }
        query += ` ORDER BY vr.created_at DESC LIMIT $${paramCount + 1} OFFSET $${paramCount + 2}`;
        params.push(parseInt(limit), offset);
        const result = await pool.query(query, params);
        let countQuery = "SELECT COUNT(*) as total FROM verification_requests vr WHERE 1=1";
        let countParams = [];
        let countParamCount = 0;
        if (status && status !== 'all') {
            countParamCount++;
            countQuery += ` AND vr.status = $${countParamCount}`;
            countParams.push(status);
        }
        if (level && level !== 'all') {
            countParamCount++;
            countQuery += ` AND vr.verification_level = $${countParamCount}`;
            countParams.push(level);
        }
        const countResult = await pool.query(countQuery, countParams);
        res.json({
            requests: result.rows,
            total: parseInt(countResult.rows[0].total),
            page: parseInt(page),
            totalPages: Math.ceil(parseInt(countResult.rows[0].total) / parseInt(limit))
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/verification/requests - Get verification requests (admin, legacy)
router.get("/verification/requests", auth, requireRole("admin"), async (req, res) => {
    try {
        const { status } = req.query;
        let query = `
            SELECT vr.*, a.company_name as advertiser_name, a.verified as advertiser_verified
            FROM verification_requests vr
            JOIN advertisers a ON vr.advertiser_id = a.id
        `;
        const params = [];
        if (status && status !== 'all') {
            query += ` WHERE vr.status = $1`;
            params.push(status);
        }
        query += ` ORDER BY vr.created_at DESC`;
        const result = await pool.query(query, params);
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/verification/:id - Get verification request details (admin)
router.get("/verification/:id", auth, requireRole("admin"), async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT vr.*, a.company_name as advertiser_name, a.verified as advertiser_verified,
                    a.verification_level as advertiser_verification_level, a.verification_date
             FROM verification_requests vr
             JOIN advertisers a ON vr.advertiser_id = a.id
             WHERE vr.id = $1`,
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/verification/approve - Approve verification request (admin)
router.post("/admin/verification/approve", auth, requireRole("admin"), async (req, res) => {
    try {
        const { requestId, verificationLevel, adminNotes } = req.body;
        if (!requestId) {
            return res.status(400).json({ message: "Request ID is required" });
        }
        const requestResult = await pool.query(
            "SELECT * FROM verification_requests WHERE id = $1",
            [requestId]
        );
        if (requestResult.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        const request = requestResult.rows[0];
        if (request.status === 'approved') {
            return res.status(400).json({ message: "Request is already approved" });
        }
        const level = verificationLevel || request.verification_level || 'basic';
        const updatedRequest = await pool.query(
            `UPDATE verification_requests 
             SET status = 'approved', 
                 admin_notes = $1, 
                 verification_level = $2,
                 reviewed_at = CURRENT_TIMESTAMP,
                 reviewed_by = $3
             WHERE id = $4
             RETURNING *`,
            [adminNotes || null, level, req.user.id, requestId]
        );
        await pool.query(
            `UPDATE advertisers 
             SET verified = 1, 
                 verification_level = $1,
                 verification_date = CURRENT_TIMESTAMP
             WHERE id = $2`,
            [level, request.advertiser_id]
        );
        await createVerificationNotification(
            request.advertiser_id,
            requestId,
            'verification_approved',
            'Verification Approved!',
            `Congratulations! Your ${level} verification request has been approved. You now have the ${level} verification badge.`
        );
        res.json({
            message: "Verification request approved successfully",
            request: updatedRequest.rows[0],
            verificationLevel: level
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/verification/reject - Reject verification request (admin)
router.post("/admin/verification/reject", auth, requireRole("admin"), async (req, res) => {
    try {
        const { requestId, rejectionReason, adminNotes } = req.body;
        if (!requestId) {
            return res.status(400).json({ message: "Request ID is required" });
        }
        if (!rejectionReason) {
            return res.status(400).json({ message: "Rejection reason is required" });
        }
        const requestResult = await pool.query(
            "SELECT * FROM verification_requests WHERE id = $1",
            [requestId]
        );
        if (requestResult.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        const request = requestResult.rows[0];
        const updatedRequest = await pool.query(
            `UPDATE verification_requests 
             SET status = 'rejected', 
                 rejection_reason = $1, 
                 admin_notes = $2,
                 reviewed_at = CURRENT_TIMESTAMP,
                 reviewed_by = $3
             WHERE id = $4
             RETURNING *`,
            [rejectionReason, adminNotes || null, req.user.id, requestId]
        );
        await createVerificationNotification(
            request.advertiser_id,
            requestId,
            'verification_rejected',
            'Verification Rejected',
            `Your verification request has been rejected. Reason: ${rejectionReason}. You can submit a new request with updated documents.`
        );
        res.json({
            message: "Verification request rejected",
            request: updatedRequest.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/verification/request-documents - Request additional documents
router.post("/admin/verification/request-documents", auth, requireRole("admin"), async (req, res) => {
    try {
        const { requestId, requestedDocuments, adminNotes } = req.body;
        if (!requestId) {
            return res.status(400).json({ message: "Request ID is required" });
        }
        if (!requestedDocuments) {
            return res.status(400).json({ message: "Requested documents description is required" });
        }
        const requestResult = await pool.query(
            "SELECT * FROM verification_requests WHERE id = $1",
            [requestId]
        );
        if (requestResult.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        const request = requestResult.rows[0];
        const updatedRequest = await pool.query(
            `UPDATE verification_requests 
             SET status = 'documents_requested', 
                 requested_documents = $1, 
                 admin_notes = $2,
                 reviewed_at = CURRENT_TIMESTAMP,
                 reviewed_by = $3
             WHERE id = $4
             RETURNING *`,
            [requestedDocuments, adminNotes || null, req.user.id, requestId]
        );
        await createVerificationNotification(
            request.advertiser_id,
            requestId,
            'documents_requested',
            'Additional Documents Required',
            `Additional documents are required for your verification. Requested: ${requestedDocuments}. Please upload the requested documents and resubmit.`
        );
        res.json({
            message: "Document request sent to advertiser",
            request: updatedRequest.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/verification/review - Legacy review endpoint (admin)
router.post("/verification/review", auth, requireRole("admin"), async (req, res) => {
    try {
        const { requestId, status, adminNotes } = req.body;
        if (!requestId || !status) {
            return res.status(400).json({ message: "Request ID and status are required" });
        }
        const requestResult = await pool.query(
            "SELECT * FROM verification_requests WHERE id = $1",
            [requestId]
        );
        if (requestResult.rows.length === 0) {
            return res.status(404).json({ message: "Verification request not found" });
        }
        const request = requestResult.rows[0];
        const updatedRequest = await pool.query(
            `UPDATE verification_requests 
             SET status = $1, 
                 admin_notes = $2,
                 rejection_reason = $3,
                 reviewed_at = CURRENT_TIMESTAMP,
                 reviewed_by = $4
             WHERE id = $5
             RETURNING *`,
            [status, adminNotes || null, status === 'rejected' ? (adminNotes || 'Rejected by admin') : null, req.user.id, requestId]
        );
        if (status === 'approved') {
            await pool.query(
                `UPDATE advertisers 
                 SET verified = 1, 
                     verification_level = $1,
                     verification_date = CURRENT_TIMESTAMP
                 WHERE id = $2`,
                [request.verification_level || 'basic', request.advertiser_id]
            );
            await createVerificationNotification(
                request.advertiser_id,
                requestId,
                'verification_approved',
                'Verification Approved!',
                `Congratulations! Your verification request has been approved.`
            );
        } else if (status === 'rejected') {
            await createVerificationNotification(
                request.advertiser_id,
                requestId,
                'verification_rejected',
                'Verification Rejected',
                `Your verification request has been rejected. Reason: ${adminNotes || 'Rejected by admin'}`
            );
        }
        res.json({
            message: `Request ${status} successfully`,
            request: updatedRequest.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/verification/:id/brand-badge - Toggle verified brand badge (admin)
router.patch("/admin/verification/:id/brand-badge", auth, requireRole("admin"), async (req, res) => {
    try {
        const advertiserId = req.params.id;
        const { verifiedBrand } = req.body;
        const result = await pool.query(
            "UPDATE advertisers SET verified_brand = $1 WHERE id = $2 RETURNING *",
            [verifiedBrand ? 1 : 0, advertiserId]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Advertiser not found" });
        }
        res.json({
            message: `Brand badge ${verifiedBrand ? 'enabled' : 'disabled'}`,
            advertiser: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;