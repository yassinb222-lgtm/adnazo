/**
 * Reviews Core (Phase 7.3)
 * POST /api/reviews — authenticated create
 * GET /api/reviews/:sellerId — public list + average + count
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();

function ensureReviewsTable() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS reviews (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            seller_id INTEGER NOT NULL,
            reviewer_id INTEGER NOT NULL,
            rating INTEGER NOT NULL,
            review_text TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
    `);
    const cols = db.prepare("PRAGMA table_info(reviews)").all().map((c) => c.name);
    if (!cols.includes("seller_id")) {
        db.exec("ALTER TABLE reviews ADD COLUMN seller_id INTEGER");
    }
    if (!cols.includes("reviewer_id")) {
        db.exec("ALTER TABLE reviews ADD COLUMN reviewer_id INTEGER");
    }
    if (!cols.includes("review_text")) {
        db.exec("ALTER TABLE reviews ADD COLUMN review_text TEXT");
    }
    db.exec(`
        CREATE INDEX IF NOT EXISTS idx_reviews_seller_id ON reviews(seller_id);
        CREATE INDEX IF NOT EXISTS idx_reviews_reviewer_id ON reviews(reviewer_id);
        CREATE INDEX IF NOT EXISTS idx_reviews_created_at ON reviews(created_at);
    `);
}
ensureReviewsTable();

function parsePagination(query) {
    const limitRaw = parseInt(query && query.limit, 10);
    const offsetRaw = parseInt(query && query.offset, 10);
    const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(limitRaw, 1), 100) : 20;
    const offset = Number.isFinite(offsetRaw) ? Math.max(offsetRaw, 0) : 0;
    return { limit, offset };
}

function insertReview(sellerId, reviewerId, rating, reviewText) {
    const cols = new Set(db.prepare("PRAGMA table_info(reviews)").all().map((c) => c.name));
    const fields = ["seller_id", "reviewer_id", "rating", "review_text"];
    const values = [sellerId, reviewerId, rating, reviewText];
    if (cols.has("user_id")) {
        fields.push("user_id");
        values.push(reviewerId);
    }
    if (cols.has("target_user_id")) {
        fields.push("target_user_id");
        values.push(sellerId);
    }
    if (cols.has("advertiser_id")) {
        fields.push("advertiser_id");
        values.push(sellerId);
    }
    if (cols.has("review")) {
        fields.push("review");
        values.push(reviewText);
    }
    const placeholders = fields.map(() => "?").join(", ");
    return db.prepare(
        `INSERT INTO reviews (${fields.join(", ")})
         VALUES (${placeholders})
         RETURNING id, seller_id, reviewer_id, rating, review_text, created_at`
    ).get(...values);
}

function mapReview(row) {
    return {
        id: row.id,
        seller_id: row.seller_id,
        reviewer_id: row.reviewer_id,
        rating: row.rating,
        review_text: row.review_text,
        created_at: row.created_at
    };
}

// POST /api/reviews
router.post("/reviews", auth, (req, res) => {
    try {
        const body = req.body || {};
        const sellerId = parseInt(body.seller_id, 10);
        const rating = Number(body.rating);
        const reviewText = body.review_text != null ? String(body.review_text).trim() : "";

        if (!Number.isInteger(sellerId) || sellerId <= 0) {
            return res.status(400).json({ error: "seller_id is required" });
        }
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
            return res.status(400).json({ error: "rating must be an integer between 1 and 5" });
        }
        if (!reviewText) {
            return res.status(400).json({ error: "review_text is required" });
        }
        if (Number(sellerId) === Number(req.user.id)) {
            return res.status(403).json({ error: "Self-review is not allowed" });
        }

        const result = insertReview(sellerId, req.user.id, rating, reviewText);

        res.status(201).json({ success: true, review: mapReview(result) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// GET /api/reviews/:sellerId
router.get("/reviews/:sellerId", (req, res) => {
    try {
        const sellerId = parseInt(req.params.sellerId, 10);
        if (!Number.isInteger(sellerId) || sellerId <= 0) {
            return res.status(400).json({ error: "sellerId is invalid" });
        }
        const { limit, offset } = parsePagination(req.query || {});
        const stats = db.prepare(
            `SELECT COUNT(*) AS review_count, AVG(rating) AS average_rating
             FROM reviews
             WHERE seller_id = ?`
        ).get(sellerId);
        const rows = db.prepare(
            `SELECT id, seller_id, reviewer_id, rating, review_text, created_at
             FROM reviews
             WHERE seller_id = ?
             ORDER BY created_at DESC, id DESC
             LIMIT ? OFFSET ?`
        ).all(sellerId, limit, offset);
        const count = Number(stats.review_count || 0);
        const average = count === 0 ? 0 : Number(Number(stats.average_rating).toFixed(2));
        res.json({
            reviews: rows.map(mapReview),
            average_rating: average,
            review_count: count,
            limit,
            offset
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
