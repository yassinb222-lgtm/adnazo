/**
 * Seller coupons (Phase 7.23)
 * Seller-owned discount codes. No payment or checkout apply.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");
const { isCurrentAdmin } = require("../../middleware/require-current-admin");

const router = Router();
const TYPES = new Set(["percentage", "fixed"]);

function ensureTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS seller_coupons (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seller_id INTEGER NOT NULL,
            code TEXT NOT NULL UNIQUE,
            discount_type TEXT NOT NULL,
            discount_value REAL NOT NULL,
            start_date DATETIME,
            end_date DATETIME,
            max_uses INTEGER,
            used_count INTEGER NOT NULL DEFAULT 0,
            active INTEGER NOT NULL DEFAULT 1,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_seller_coupons_seller_id ON seller_coupons(seller_id);
        CREATE UNIQUE INDEX IF NOT EXISTS idx_seller_coupons_code ON seller_coupons(code);
    `);
}
ensureTable();

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function mapCoupon(row) {
    return {
        id: row.id,
        seller_id: row.seller_id,
        code: row.code,
        discount_type: row.discount_type,
        discount_value: Number(row.discount_value),
        start_date: row.start_date || null,
        end_date: row.end_date || null,
        max_uses: row.max_uses == null ? null : Number(row.max_uses),
        used_count: Number(row.used_count) || 0,
        active: Boolean(Number(row.active)),
        created_at: row.created_at
    };
}

function normalizeCode(raw) {
    return String(raw || "").trim().toUpperCase();
}

function parseDiscount(body) {
    const discount_type = body.discount_type != null ? String(body.discount_type).trim().toLowerCase() : "";
    const discount_value = Number(body.discount_value);
    if (!TYPES.has(discount_type)) return { error: "discount_type must be percentage or fixed" };
    if (!Number.isFinite(discount_value) || discount_value <= 0) return { error: "discount_value must be greater than 0" };
    if (discount_type === "percentage" && discount_value > 100) return { error: "percentage cannot exceed 100" };
    return { discount_type, discount_value };
}

function invalidReason(row) {
    if (!row) return "invalid_coupon";
    if (!Number(row.active)) return "coupon_disabled";
    const now = Date.now();
    if (row.start_date && new Date(row.start_date).getTime() > now) return "coupon_not_started";
    if (row.end_date && new Date(row.end_date).getTime() < now) return "coupon_expired";
    if (row.max_uses != null && Number(row.used_count) >= Number(row.max_uses)) return "usage_limit_reached";
    return null;
}

function loadOwned(id, userId, res) {
    const row = db.prepare("SELECT * FROM seller_coupons WHERE id = ?").get(id);
    if (!row) {
        res.status(404).json({ error: "Coupon not found" });
        return null;
    }
    if (Number(row.seller_id) !== Number(userId) && !isCurrentAdmin(userId)) {
        res.status(403).json({ error: "Forbidden" });
        return null;
    }
    return row;
}

router.post("/coupons", auth, (req, res) => {
    try {
        const body = req.body || {};
        const code = normalizeCode(body.code);
        if (!code || code.length > 40) return res.status(400).json({ error: "code is required" });
        const parsed = parseDiscount(body);
        if (parsed.error) return res.status(400).json({ error: parsed.error });
        let max_uses = null;
        if (body.max_uses != null && body.max_uses !== "") {
            max_uses = parseInt(body.max_uses, 10);
            if (!Number.isInteger(max_uses) || max_uses < 1) {
                return res.status(400).json({ error: "max_uses must be a positive integer" });
            }
        }
        const start_date = body.start_date ? String(body.start_date) : null;
        const end_date = body.end_date ? String(body.end_date) : null;
        if (start_date && end_date && new Date(end_date) < new Date(start_date)) {
            return res.status(400).json({ error: "end_date must be after start_date" });
        }
        const active = body.active == null ? 1 : (body.active ? 1 : 0);
        const exists = db.prepare("SELECT id FROM seller_coupons WHERE code = ?").get(code);
        if (exists) return res.status(400).json({ error: "code_already_exists" });
        const row = db.prepare(
            `INSERT INTO seller_coupons
             (seller_id, code, discount_type, discount_value, start_date, end_date, max_uses, used_count, active)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)
             RETURNING *`
        ).get(req.user.id, code, parsed.discount_type, parsed.discount_value, start_date, end_date, max_uses, active);
        res.status(201).json(mapCoupon(row));
    } catch (err) {
        if (String(err.message).includes("UNIQUE")) {
            return res.status(400).json({ error: "code_already_exists" });
        }
        res.status(500).json({ error: err.message });
    }
});

router.get("/coupons", auth, (req, res) => {
    try {
        const rows = isCurrentAdmin(req.user.id)
            ? db.prepare("SELECT * FROM seller_coupons ORDER BY id DESC").all()
            : db.prepare("SELECT * FROM seller_coupons WHERE seller_id = ? ORDER BY id DESC").all(req.user.id);
        res.json({ items: rows.map(mapCoupon) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post("/coupons/validate", auth, (req, res) => {
    try {
        const code = normalizeCode(req.body && req.body.code);
        if (!code) return res.status(400).json({ error: "code is required" });
        const row = db.prepare("SELECT * FROM seller_coupons WHERE code = ?").get(code);
        const reason = invalidReason(row);
        if (reason) return res.status(400).json({ valid: false, error: reason });
        res.json({ valid: true, coupon: mapCoupon(row) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.patch("/coupons/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid coupon id" });
        const row = loadOwned(id, req.user.id, res);
        if (!row) return;
        const body = req.body || {};
        let { discount_type, discount_value, start_date, end_date, max_uses, active, code } = row;
        if (body.code != null) {
            code = normalizeCode(body.code);
            if (!code) return res.status(400).json({ error: "code is required" });
            const clash = db.prepare("SELECT id FROM seller_coupons WHERE code = ? AND id != ?").get(code, id);
            if (clash) return res.status(400).json({ error: "code_already_exists" });
        }
        if (body.discount_type != null || body.discount_value != null) {
            const parsed = parseDiscount({
                discount_type: body.discount_type != null ? body.discount_type : discount_type,
                discount_value: body.discount_value != null ? body.discount_value : discount_value
            });
            if (parsed.error) return res.status(400).json({ error: parsed.error });
            discount_type = parsed.discount_type;
            discount_value = parsed.discount_value;
        }
        if (body.start_date !== undefined) start_date = body.start_date ? String(body.start_date) : null;
        if (body.end_date !== undefined) end_date = body.end_date ? String(body.end_date) : null;
        if (start_date && end_date && new Date(end_date) < new Date(start_date)) {
            return res.status(400).json({ error: "end_date must be after start_date" });
        }
        if (body.max_uses !== undefined) {
            if (body.max_uses == null || body.max_uses === "") max_uses = null;
            else {
                max_uses = parseInt(body.max_uses, 10);
                if (!Number.isInteger(max_uses) || max_uses < 1) {
                    return res.status(400).json({ error: "max_uses must be a positive integer" });
                }
            }
        }
        if (body.active != null) {
            if (typeof body.active !== "boolean" && body.active !== 0 && body.active !== 1) {
                return res.status(400).json({ error: "Invalid active" });
            }
            active = body.active ? 1 : 0;
        }
        const updated = db.prepare(
            `UPDATE seller_coupons
             SET code = ?, discount_type = ?, discount_value = ?, start_date = ?, end_date = ?, max_uses = ?, active = ?
             WHERE id = ?
             RETURNING *`
        ).get(code, discount_type, discount_value, start_date, end_date, max_uses, active ? 1 : 0, id);
        res.json(mapCoupon(updated));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/coupons/:id", auth, (req, res) => {
    try {
        const id = parseId(req.params.id);
        if (!id) return res.status(400).json({ error: "Invalid coupon id" });
        const row = loadOwned(id, req.user.id, res);
        if (!row) return;
        db.prepare("DELETE FROM seller_coupons WHERE id = ?").run(id);
        res.json({ success: true, id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
