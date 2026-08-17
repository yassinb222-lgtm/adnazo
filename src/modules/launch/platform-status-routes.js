/**
 * Official platform integration status routes (Phase 9.3)
 * Read-only. Does not call Meta or Google.
 */
const { Router } = require("express");
const { auth, requireCurrentAdmin } = require("../../middleware/legacy-auth");
const { getPlatformStatus } = require("./platform-status");

const router = Router();
const adminOnly = [auth, requireCurrentAdmin];

router.get("/admin/integrations/status", ...adminOnly, (req, res) => {
    res.json({ success: true, view: "status", ...getPlatformStatus() });
});

router.get("/admin/integrations/credentials", ...adminOnly, (req, res) => {
    const data = getPlatformStatus();
    res.json({
        success: true,
        view: "credentials",
        generated_at: data.generated_at,
        outbound_calls: false,
        credentials: data.providers
    });
});

router.get("/admin/integrations/diagnostics", ...adminOnly, (req, res) => {
    const data = getPlatformStatus();
    res.json({
        success: true,
        view: "diagnostics",
        generated_at: data.generated_at,
        outbound_calls: false,
        diagnostics: data.diagnostics,
        providers: Object.fromEntries(
            Object.entries(data.providers).map(([id, p]) => [id, { status: p.status, fields: p.fields.map((f) => ({ id: f.id, status: f.status })) }])
        )
    });
});

module.exports = router;
