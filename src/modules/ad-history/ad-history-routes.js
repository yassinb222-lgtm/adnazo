/**
 * Ad Version History Routes
 *
 * Extracted from server.js (Phase 7.9 — Low-Risk Extraction).
 * Provides version tracking, version retrieval, and version comparison
 * for advertisements. Preserves all API contracts, permissions, responses,
 * middleware, and error shapes.
 *
 * The `recordAdVersion` helper is exported so server.js can continue to
 * record versions on ad create/update operations without code duplication.
 */
const { Router } = require('express');
const pool = require('../../../db');
const { auth } = require('../../middleware/legacy-auth');

const router = Router();

async function getAdById(adId) {
    const result = await pool.query("SELECT * FROM ads WHERE id = $1", [adId]);
    return result.rows[0] || null;
}

async function recordAdVersion({ adId, ad }) {
    try {
        const versionResult = await pool.query(
            "SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version FROM ad_versions WHERE ad_id = $1",
            [adId]
        );
        const nextVersion = versionResult.rows[0].next_version;

        await pool.query(
            `INSERT INTO ad_versions (
                ad_id, version_number, title, description, image_url, video_url
            ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [
                adId,
                nextVersion,
                ad.title || null,
                ad.description || null,
                ad.image_url || null,
                ad.video_url || null
            ]
        );
    } catch (err) {
        console.error("Failed to record ad version:", err.message);
    }
}

// ===== Advertisement Version History API =====

// Get all versions for an ad
router.get("/ads/:id/versions", auth, async (req, res) => {
    try {
        const ad = await getAdById(req.params.id);
        if (!ad) {
            return res.status(404).json({ message: "Ad not found" });
        }

        const result = await pool.query(
            `SELECT id, ad_id, version_number, title, description, image_url, video_url, created_at
             FROM ad_versions
             WHERE ad_id = $1
             ORDER BY version_number DESC`,
            [req.params.id]
        );

        res.json({
            ad: {
                id: ad.id,
                title: ad.title,
                description: ad.description,
                image_url: ad.image_url,
                video_url: ad.video_url
            },
            versions: result.rows,
            totalVersions: result.rows.length
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Get a single version
router.get("/ads/:id/versions/:versionId", auth, async (req, res) => {
    try {
        const result = await pool.query(
            `SELECT id, ad_id, version_number, title, description, image_url, video_url, created_at
             FROM ad_versions
             WHERE ad_id = $1 AND id = $2`,
            [req.params.id, req.params.versionId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Version not found" });
        }

        res.json(result.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Compare two versions of an ad
router.get("/ads/:id/versions/compare", auth, async (req, res) => {
    try {
        const { from, to } = req.query;
        if (!from || !to) {
            return res.status(400).json({ message: "Both 'from' and 'to' version IDs are required" });
        }

        const result = await pool.query(
            `SELECT id, ad_id, version_number, title, description, image_url, video_url, created_at
             FROM ad_versions
             WHERE ad_id = $1 AND id IN ($2, $3)`,
            [req.params.id, from, to]
        );

        if (result.rows.length !== 2) {
            return res.status(404).json({ message: "One or both versions not found" });
        }

        const versionMap = {};
        result.rows.forEach((version) => {
            versionMap[version.id] = version;
        });

        const fromVersion = versionMap[from];
        const toVersion = versionMap[to];

        const fields = ["title", "description", "image_url", "video_url"];
        const changes = fields.map((field) => {
            const oldValue = fromVersion[field] || "";
            const newValue = toVersion[field] || "";
            return {
                field,
                oldValue,
                newValue,
                changed: oldValue !== newValue
            };
        }).filter((change) => change.changed);

        res.json({
            from: fromVersion,
            to: toVersion,
            changes
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Restore a previous version of an ad
router.post("/ads/:id/versions/:versionId/restore", auth, async (req, res) => {
    try {
        const ad = await getAdById(req.params.id);
        if (!ad) {
            return res.status(404).json({ message: "Ad not found" });
        }

        const versionResult = await pool.query(
            `SELECT * FROM ad_versions WHERE ad_id = $1 AND id = $2`,
            [req.params.id, req.params.versionId]
        );

        if (versionResult.rows.length === 0) {
            return res.status(404).json({ message: "Version not found" });
        }

        const version = versionResult.rows[0];

        const result = await pool.query(
            `UPDATE ads
             SET title = $1,
                 description = $2,
                 image_url = $3,
                 video_url = $4
             WHERE id = $5
             RETURNING *`,
            [
                version.title || ad.title,
                version.description || ad.description,
                version.image_url || ad.image_url,
                version.video_url || ad.video_url,
                req.params.id
            ]
        );

        // Record the restore as a new version
        await recordAdVersion({ adId: result.rows[0].id, ad: result.rows[0] });

        res.json({
            message: "Ad restored to version " + version.version_number,
            ad: result.rows[0]
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

module.exports = router;
module.exports.recordAdVersion = recordAdVersion;