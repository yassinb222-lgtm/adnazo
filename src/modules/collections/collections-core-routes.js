/**
 * Marketplace collections (Phase 7.17)
 * Owner-only named lists of ads. No sharing, no public collections.
 */
const { Router } = require("express");
const { db } = require("../../../db");
const { auth } = require("../../middleware/legacy-auth");

const router = Router();
const MAX_COLLECTIONS = 100;
const MAX_ADS_PER_COLLECTION = 500;
const MAX_NAME = 120;

function ensureTables() {
    db.exec(`
        CREATE TABLE IF NOT EXISTS collections (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );
        CREATE INDEX IF NOT EXISTS idx_collections_user_id ON collections(user_id);

        CREATE TABLE IF NOT EXISTS collection_ads (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            collection_id INTEGER NOT NULL,
            ad_id INTEGER NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(collection_id, ad_id)
        );
        CREATE INDEX IF NOT EXISTS idx_collection_ads_collection_id ON collection_ads(collection_id);
        CREATE INDEX IF NOT EXISTS idx_collection_ads_ad_id ON collection_ads(ad_id);
    `);
}
ensureTables();

function parseId(raw) {
    const id = parseInt(raw, 10);
    return Number.isInteger(id) && id > 0 ? id : null;
}

function mapCollection(row) {
    return {
        id: row.id,
        user_id: row.user_id,
        name: row.name,
        created_at: row.created_at,
        updated_at: row.updated_at
    };
}

function loadCollection(id) {
    return db.prepare(
        "SELECT id, user_id, name, created_at, updated_at FROM collections WHERE id = ?"
    ).get(id);
}

function requireOwnedCollection(req, res) {
    const id = parseId(req.params.id);
    if (!id) {
        res.status(400).json({ error: "Invalid collection id" });
        return null;
    }
    const row = loadCollection(id);
    if (!row) {
        res.status(404).json({ error: "Collection not found" });
        return null;
    }
    if (Number(row.user_id) !== Number(req.user.id)) {
        res.status(403).json({ error: "Forbidden" });
        return null;
    }
    return row;
}

router.post("/collections", auth, (req, res) => {
    try {
        const name = req.body && req.body.name != null ? String(req.body.name).trim() : "";
        if (!name) return res.status(400).json({ error: "name is required" });
        if (name.length > MAX_NAME) return res.status(400).json({ error: "name is too long" });
        const count = db.prepare("SELECT COUNT(*) AS c FROM collections WHERE user_id = ?").get(req.user.id).c;
        if (count >= MAX_COLLECTIONS) {
            return res.status(400).json({ error: "collection_limit_reached" });
        }
        const row = db.prepare(
            `INSERT INTO collections (user_id, name)
             VALUES (?, ?)
             RETURNING id, user_id, name, created_at, updated_at`
        ).get(req.user.id, name);
        res.status(201).json(mapCollection(row));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/collections", auth, (req, res) => {
    try {
        const rows = db.prepare(
            `SELECT id, user_id, name, created_at, updated_at
             FROM collections
             WHERE user_id = ?
             ORDER BY created_at DESC, id DESC`
        ).all(req.user.id);
        res.json({ items: rows.map(mapCollection) });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.get("/collections/:id", auth, (req, res) => {
    try {
        const collection = requireOwnedCollection(req, res);
        if (!collection) return;
        const ads = db.prepare(
            `SELECT a.id, a.title, a.status, ca.created_at AS saved_at
             FROM collection_ads ca
             LEFT JOIN ads a ON a.id = ca.ad_id
             WHERE ca.collection_id = ?
             ORDER BY ca.created_at DESC, ca.id DESC`
        ).all(collection.id);
        res.json({
            collection: mapCollection(collection),
            ads,
            count: ads.length
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.patch("/collections/:id", auth, (req, res) => {
    try {
        const collection = requireOwnedCollection(req, res);
        if (!collection) return;
        const name = req.body && req.body.name != null ? String(req.body.name).trim() : "";
        if (!name) return res.status(400).json({ error: "name is required" });
        if (name.length > MAX_NAME) return res.status(400).json({ error: "name is too long" });
        const row = db.prepare(
            `UPDATE collections
             SET name = ?, updated_at = CURRENT_TIMESTAMP
             WHERE id = ?
             RETURNING id, user_id, name, created_at, updated_at`
        ).get(name, collection.id);
        res.json(mapCollection(row));
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.delete("/collections/:id", auth, (req, res) => {
    try {
        const collection = requireOwnedCollection(req, res);
        if (!collection) return;
        const del = db.transaction((id) => {
            db.prepare("DELETE FROM collection_ads WHERE collection_id = ?").run(id);
            db.prepare("DELETE FROM collections WHERE id = ?").run(id);
        });
        del(collection.id);
        res.json({ success: true, id: collection.id });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

router.post("/collections/:id/ads", auth, (req, res) => {
    try {
        const collection = requireOwnedCollection(req, res);
        if (!collection) return;
        const adId = parseId(req.body && req.body.ad_id);
        if (!adId) return res.status(400).json({ error: "ad_id is required" });
        const ad = db.prepare("SELECT id FROM ads WHERE id = ?").get(adId);
        if (!ad) return res.status(404).json({ error: "Ad not found" });
        const existing = db.prepare(
            "SELECT id FROM collection_ads WHERE collection_id = ? AND ad_id = ?"
        ).get(collection.id, adId);
        if (existing) return res.status(400).json({ error: "duplicate_ad" });
        const count = db.prepare(
            "SELECT COUNT(*) AS c FROM collection_ads WHERE collection_id = ?"
        ).get(collection.id).c;
        if (count >= MAX_ADS_PER_COLLECTION) {
            return res.status(400).json({ error: "ad_limit_reached" });
        }
        const row = db.prepare(
            `INSERT INTO collection_ads (collection_id, ad_id)
             VALUES (?, ?)
             RETURNING id, collection_id, ad_id, created_at`
        ).get(collection.id, adId);
        res.status(201).json(row);
    } catch (err) {
        if (String(err.message).includes("UNIQUE")) {
            return res.status(400).json({ error: "duplicate_ad" });
        }
        res.status(500).json({ error: err.message });
    }
});

router.delete("/collections/:id/ads/:adId", auth, (req, res) => {
    try {
        const collection = requireOwnedCollection(req, res);
        if (!collection) return;
        const adId = parseId(req.params.adId);
        if (!adId) return res.status(400).json({ error: "Invalid ad id" });
        const result = db.prepare(
            "DELETE FROM collection_ads WHERE collection_id = ? AND ad_id = ?"
        ).run(collection.id, adId);
        if (result.changes === 0) {
            return res.status(404).json({ error: "Ad not in collection" });
        }
        res.json({ success: true, collection_id: collection.id, ad_id: adId });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.MAX_COLLECTIONS = MAX_COLLECTIONS;
module.exports.MAX_ADS_PER_COLLECTION = MAX_ADS_PER_COLLECTION;
