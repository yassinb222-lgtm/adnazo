/* Admin Module */
const { Router } = require("express");
const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const multer = require("multer");
const pool = require("../../../db");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const { assertSafeExternalUrl } = require("../../security/ssrf-guard");
const { buildAdminDashboardPayload } = require("../../admin-utils");
const { normalizeImportedAd, findDuplicateInList } = require("../../import-utils");
const { parseCsv } = require("../../utils/system-helpers");
const { checkAdLimit, UNAVAILABLE_MESSAGE } = require("../../utils/subscription-helpers");

const router = Router();

const uploadsDir = path.join(__dirname, "..", "..", "..", "uploads", "ads");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const safeName = file.originalname.replace(/\s+/g, "-");
        cb(null, `${Date.now()}-${safeName}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }
});

// Helper: Create notification
async function createNotification(userId, type, title, message, metadata = {}) {
    if (!userId) return;
    await pool.query(
        "INSERT INTO notifications (user_id, type, title, message, metadata) VALUES ($1, $2, $3, $4, $5)",
        [userId, type, title, message, JSON.stringify(metadata)]
    );
}

// Helper: Insert import log
async function insertImportLog({ sourceType, sourceName, total, imported, duplicates, status, message }) {
    return pool.query(
        `INSERT INTO import_logs (source_type, source_name, records_total, records_imported, duplicates_detected, status, message)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [sourceType, sourceName, total, imported, duplicates, status, message]
    );
}

// Helper: Import ads from records
async function importAdsFromRecords({ userId, records = [], sourceType, sourceName }) {
    const existing = await pool.query("SELECT title, description, country, city, platform FROM ads WHERE advertiser_id = $1", [userId]);
    const normalizedCandidates = records.map((record) => normalizeImportedAd(record));
    const inserted = [];
    let duplicates = 0;

    for (const candidate of normalizedCandidates) {
        const duplicate = findDuplicateInList(existing.rows, candidate);
        if (duplicate) {
            duplicates += 1;
            continue;
        }

        const limit = await checkAdLimit(userId);
        if (!limit.can_create) {
            if (limit.httpStatus === 503) {
                const err = new Error(UNAVAILABLE_MESSAGE);
                err.code = "AD_LIMIT_UNAVAILABLE";
                throw err;
            }
            return { inserted, duplicates, limitDenial: limit };
        }

        const result = await pool.query(
            `INSERT INTO ads (
                advertiser_id, product_name, title, description, image_url, video_url, country, city, category, brand, website_link, platform, status, views, clicks, favorites, shares, is_draft, is_archived
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 0, 0, 0, 0, $14, $15) RETURNING *`,
            [
                userId,
                candidate.product_name,
                candidate.title,
                candidate.description,
                null,
                null,
                candidate.country,
                candidate.city,
                candidate.category,
                candidate.brand,
                candidate.website_link,
                candidate.platform,
                candidate.status,
                candidate.is_draft,
                candidate.is_archived
            ]
        );
        inserted.push(result.rows[0]);
    }

    return { inserted, duplicates };
}

function sendImportFailure(res, err) {
    if (err && err.code === "AD_LIMIT_UNAVAILABLE") {
        return res.status(503).json({ error: UNAVAILABLE_MESSAGE });
    }
    res.status(500).json({ error: err.message });
}

function respondImportResult(res, result, message) {
    if (result.limitDenial && result.inserted.length === 0) {
        const check = result.limitDenial;
        return res.status(check.httpStatus || 403).json({
            error: check.message,
            current_ads: check.current_ads,
            max_ads: check.max_ads === Infinity ? -1 : check.max_ads,
            plan: check.plan_name,
            imported: 0,
            duplicates: result.duplicates
        });
    }
    return res.json({
        message,
        imported: result.inserted.length,
        duplicates: result.duplicates,
        limit_reached: Boolean(result.limitDenial)
    });
}

// Helper: Fetch external JSON (SSRF-guarded)
async function fetchExternalJson(url) {
    const parsed = await assertSafeExternalUrl(url);
    const safeUrl = parsed.toString();
    return new Promise((resolve, reject) => {
        const transport = parsed.protocol === "https:" ? https : http;
        const request = transport.get(safeUrl, (response) => {
            if (response.statusCode >= 300 && response.statusCode < 400) {
                response.resume();
                reject(new Error("Redirects are not allowed"));
                return;
            }
            let data = '';
            response.on('data', (chunk) => {
                data += chunk;
            });
            response.on('end', () => {
                try {
                    const parsedBody = JSON.parse(data);
                    resolve(parsedBody);
                } catch (err) {
                    reject(err);
                }
            });
        });
        request.on('error', reject);
    });
}

// GET /api/admin/dashboard - Admin dashboard
router.get("/admin/dashboard", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const [usersRes, advertisersRes, adsRes, messagesRes] = await Promise.all([
            pool.query("SELECT id, full_name, email, role, created_at FROM users ORDER BY id DESC"),
            pool.query("SELECT id, company_name, email, phone, website, created_at FROM advertisers ORDER BY id DESC"),
            pool.query("SELECT id, title, status, advertiser_id, views, clicks, favorites, shares, is_archived, is_draft, created_at FROM ads ORDER BY id DESC"),
            pool.query("SELECT id, sender_id, receiver_id, message, created_at FROM messages ORDER BY id DESC")
        ]);

        const payload = buildAdminDashboardPayload({
            users: usersRes.rows,
            advertisers: advertisersRes.rows,
            ads: adsRes.rows,
            messages: messagesRes.rows
        });

        payload.users = usersRes.rows;
        payload.advertisers = advertisersRes.rows;
        payload.ads = adsRes.rows;
        payload.messages = messagesRes.rows;
        payload.pendingAds = adsRes.rows.filter((ad) => ad.status === "pending_review" || ad.status === "draft");

        res.json(payload);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/users - Get all users
router.get("/admin/users", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("SELECT id, full_name, email, role, created_at FROM users ORDER BY id DESC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/users/:id/role - Update user role
router.patch("/admin/users/:id/role", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const { role } = req.body;
        const normalizedRole = (role || "user").toString().trim().toLowerCase();
        const forbidden = new Set(["superadmin", "super_admin", "system", "root", "staff", "support_admin"]);
        if (forbidden.has(normalizedRole)) {
            return res.status(400).json({ message: "Invalid role" });
        }
        const result = await pool.query(
            "UPDATE users SET role = $1 WHERE id = $2 RETURNING id, full_name, email, role",
            [normalizedRole, req.params.id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/admin/users/:id - Delete a user
router.delete("/admin/users/:id", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("DELETE FROM users WHERE id = $1 RETURNING id", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "User not found" });
        }
        res.json({ message: "User deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/advertisers - Get all advertisers
router.get("/admin/advertisers", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("SELECT id, company_name, email, phone, website, created_at FROM advertisers ORDER BY id DESC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/admin/advertisers/:id - Delete an advertiser
router.delete("/admin/advertisers/:id", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("DELETE FROM advertisers WHERE id = $1 RETURNING id", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Advertiser not found" });
        }
        res.json({ message: "Advertiser deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/admin/ads - Get all ads
router.get("/admin/ads", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("SELECT id, title, status, advertiser_id, views, clicks, favorites, shares, is_archived, is_draft, created_at FROM ads ORDER BY id DESC");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/ads/:id/approve - Approve an ad
router.patch("/admin/ads/:id/approve", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE ads SET status = 'active', is_draft = false, is_archived = false WHERE id = $1 RETURNING id, title, status, advertiser_id",
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }
        await createNotification(result.rows[0].advertiser_id, 'ad_approved', 'تمت الموافقة على الإعلان', `تمت الموافقة على إعلانك: ${result.rows[0].title}`, { adId: result.rows[0].id });
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/ads/:id/reject - Reject an ad
router.patch("/admin/ads/:id/reject", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE ads SET status = 'rejected', is_draft = false WHERE id = $1 RETURNING id, title, status",
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// PATCH /api/admin/ads/:id/archive - Archive an ad
router.patch("/admin/ads/:id/archive", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query(
            "UPDATE ads SET status = 'archived', is_archived = true WHERE id = $1 RETURNING id, title, status",
            [req.params.id]
        );
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }
        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// DELETE /api/admin/ads/:id - Delete an ad
router.delete("/admin/ads/:id", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("DELETE FROM ads WHERE id = $1 RETURNING id", [req.params.id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Ad not found" });
        }
        res.json({ message: "Ad deleted" });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// POST /api/admin/import/csv - Import ads from CSV
router.post("/admin/import/csv", auth, requireCurrentAdmin, upload.single("file"), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ message: "Please upload a CSV file" });
        }

        const csvText = fs.readFileSync(req.file.path, "utf8");
        const rows = parseCsv(csvText);
        const result = await importAdsFromRecords({
            userId: req.user.id,
            records: rows,
            sourceType: "csv",
            sourceName: req.file.originalname
        });

        await insertImportLog({
            sourceType: "csv",
            sourceName: req.file.originalname,
            total: rows.length,
            imported: result.inserted.length,
            duplicates: result.duplicates,
            status: "success",
            message: "CSV import completed"
        });

        respondImportResult(res, result, "CSV import completed");
    } catch (err) {
        await insertImportLog({
            sourceType: "csv",
            sourceName: req.file ? req.file.originalname : "unknown",
            total: 0,
            imported: 0,
            duplicates: 0,
            status: "error",
            message: err.code === "AD_LIMIT_UNAVAILABLE" ? UNAVAILABLE_MESSAGE : err.message
        });
        sendImportFailure(res, err);
    }
});

// POST /api/admin/import/json - Import ads from JSON
router.post("/admin/import/json", auth, requireCurrentAdmin, upload.single("file"), async (req, res) => {
    try {
        let records = [];
        if (req.file) {
            const text = fs.readFileSync(req.file.path, "utf8");
            const parsed = JSON.parse(text);
            records = Array.isArray(parsed) ? parsed : [parsed];
        } else if (req.body && typeof req.body === "object") {
            records = Array.isArray(req.body) ? req.body : [req.body];
        }

        const result = await importAdsFromRecords({
            userId: req.user.id,
            records,
            sourceType: "json",
            sourceName: req.file ? req.file.originalname : "inline-json"
        });

        await insertImportLog({
            sourceType: "json",
            sourceName: req.file ? req.file.originalname : "inline-json",
            total: records.length,
            imported: result.inserted.length,
            duplicates: result.duplicates,
            status: "success",
            message: "JSON import completed"
        });

        respondImportResult(res, result, "JSON import completed");
    } catch (err) {
        await insertImportLog({
            sourceType: "json",
            sourceName: req.file ? req.file.originalname : "inline-json",
            total: 0,
            imported: 0,
            duplicates: 0,
            status: "error",
            message: err.code === "AD_LIMIT_UNAVAILABLE" ? UNAVAILABLE_MESSAGE : err.message
        });
        sendImportFailure(res, err);
    }
});

// POST /api/admin/import/api - Import ads from API
router.post("/admin/import/api", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const endpoint = req.body.url || req.body.endpoint;
        if (!endpoint) {
            return res.status(400).json({ message: "Please provide an API URL" });
        }

        const payload = await fetchExternalJson(endpoint);
        const records = Array.isArray(payload) ? payload : (payload.records || payload.data || []);
        const result = await importAdsFromRecords({
            userId: req.user.id,
            records,
            sourceType: "api",
            sourceName: endpoint
        });

        await insertImportLog({
            sourceType: "api",
            sourceName: endpoint,
            total: records.length,
            imported: result.inserted.length,
            duplicates: result.duplicates,
            status: "success",
            message: "API import completed"
        });

        respondImportResult(res, result, "API import completed");
    } catch (err) {
        await insertImportLog({
            sourceType: "api",
            sourceName: req.body.url || req.body.endpoint || "unknown",
            total: 0,
            imported: 0,
            duplicates: 0,
            status: "error",
            message: err.code === "AD_LIMIT_UNAVAILABLE" ? UNAVAILABLE_MESSAGE : err.message
        });
        sendImportFailure(res, err);
    }
});

// GET /api/admin/import/logs - Get import logs
router.get("/admin/import/logs", auth, requireCurrentAdmin, async (req, res) => {
    try {
        const result = await pool.query("SELECT * FROM import_logs ORDER BY id DESC LIMIT 20");
        res.json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;