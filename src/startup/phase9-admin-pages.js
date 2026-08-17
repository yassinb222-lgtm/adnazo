/**
 * Phase 9 admin HTML pages — integrations + observability.
 * Pages consume existing operations / launch APIs. No new business logic.
 */
const path = require("path");
const fs = require("fs");

const PHASE9_PAGES = [
    { paths: ["/admin/integrations", "/admin/integrations/status"], file: "public/admin/platform-integrations.html" },
    { paths: ["/admin/integrations/credentials"], file: "public/admin/platform-credentials.html" },
    { paths: ["/admin/integrations/diagnostics"], file: "public/admin/platform-diagnostics.html" },
    { paths: ["/admin/health", "/admin/observability/system"], file: "public/admin/health-system.html" },
    { paths: ["/admin/queue-health", "/admin/observability/queue"], file: "public/admin/health-queue.html" },
    { paths: ["/admin/provider-health", "/admin/observability/providers"], file: "public/admin/health-providers.html" },
    { paths: ["/admin/database-health", "/admin/observability/database"], file: "public/admin/health-database.html" },
    { paths: ["/admin/search-health", "/admin/observability/search"], file: "public/admin/health-search.html" }
];

function registerPhase9AdminPages(app, rootDir) {
    for (const entry of PHASE9_PAGES) {
        const abs = path.join(rootDir, entry.file);
        for (const routePath of entry.paths) {
            app.get(routePath, (req, res) => {
                if (!fs.existsSync(abs)) {
                    return res.status(404).send("Admin page not found");
                }
                res.sendFile(abs);
            });
        }
    }
}

module.exports = { registerPhase9AdminPages, PHASE9_PAGES };
