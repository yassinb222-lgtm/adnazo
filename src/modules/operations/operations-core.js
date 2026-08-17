/**
 * Production operations collectors (Phase 7.12)
 * Read-only health, metrics, backups, readiness. No business logic.
 */
const fs = require("fs");
const path = require("path");
const http = require("http");
const https = require("https");
const net = require("net");
const { db } = require("../../../db");

const STARTED_AT = Date.now();
const PROBE_MS = 250;

function tableCount(table) {
    try {
        return Number(db.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get().c) || 0;
    } catch (_) {
        return 0;
    }
}

function probeTcp(host, port, timeoutMs) {
    return new Promise((resolve) => {
        const socket = net.connect({ host, port });
        const timer = setTimeout(() => {
            socket.destroy();
            resolve(false);
        }, timeoutMs);
        socket.once("connect", () => {
            clearTimeout(timer);
            socket.end();
            resolve(true);
        });
        socket.once("error", () => {
            clearTimeout(timer);
            resolve(false);
        });
    });
}

function probeHttp(url, timeoutMs) {
    return new Promise((resolve) => {
        let parsed;
        try {
            parsed = new URL(url);
        } catch (_) {
            return resolve(false);
        }
        const lib = parsed.protocol === "https:" ? https : http;
        const req = lib.request({
            hostname: parsed.hostname,
            port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
            path: parsed.pathname || "/",
            method: "GET",
            timeout: timeoutMs
        }, (res) => {
            res.resume();
            resolve(res.statusCode >= 200 && res.statusCode < 500);
        });
        req.on("timeout", () => {
            req.destroy();
            resolve(false);
        });
        req.on("error", () => resolve(false));
        req.end();
    });
}

async function checkDatabase() {
    const start = Date.now();
    try {
        db.prepare("SELECT 1").get();
        return { status: "ok", latency_ms: Date.now() - start };
    } catch (err) {
        return { status: "error", latency_ms: Date.now() - start, error: err.message };
    }
}

async function checkRedis() {
    if (process.env.REDIS_DISABLED === "true") {
        return { status: "disabled" };
    }
    const url = process.env.REDIS_URL;
    let host = process.env.REDIS_HOST;
    let port = parseInt(process.env.REDIS_PORT || "6379", 10);
    if (!host && url) {
        try {
            const parsed = new URL(url);
            host = parsed.hostname;
            port = parseInt(parsed.port || "6379", 10);
        } catch (_) { /* ignore */ }
    }
    if (!host) return { status: "not_configured" };
    const ok = await probeTcp(host, port, PROBE_MS);
    return { status: ok ? "ok" : "unavailable", host, port };
}

async function checkMeilisearch() {
    const host = process.env.MEILI_HOST || process.env.MEILISEARCH_HOST;
    if (!host) return { status: "not_configured" };
    const healthUrl = host.replace(/\/$/, "") + "/health";
    const ok = await probeHttp(healthUrl, PROBE_MS);
    return { status: ok ? "ok" : "unavailable", host };
}

function memoryUsage() {
    const mem = process.memoryUsage();
    return {
        rss_mb: Math.round(mem.rss / 1024 / 1024),
        heap_used_mb: Math.round(mem.heapUsed / 1024 / 1024),
        heap_total_mb: Math.round(mem.heapTotal / 1024 / 1024)
    };
}

async function getHealth() {
    const [database, redis, meilisearch] = await Promise.all([
        checkDatabase(),
        checkRedis(),
        checkMeilisearch()
    ]);
    return {
        database: database.status,
        redis: redis.status,
        meilisearch: meilisearch.status,
        uptime: Math.round(process.uptime()),
        uptime_ms: Date.now() - STARTED_AT,
        memory_usage: memoryUsage(),
        node_version: process.version,
        details: { database, redis, meilisearch }
    };
}

function getMetrics() {
    return {
        users_count: tableCount("users"),
        advertisers_count: tableCount("advertisers"),
        ads_count: tableCount("ads"),
        conversations_count: tableCount("conversations"),
        reports_count: tableCount("moderation_reports") + tableCount("user_reports"),
        verification_requests_count: tableCount("verification_requests")
    };
}

function getBackups() {
    const retentionCount = parseInt(process.env.BACKUP_RETENTION_COUNT || process.env.BACKUP_RETENTION_DAYS || "30", 10) || 30;
    try {
        const backupOrchestrator = require("../../production/backup-orchestrator");
        const status = backupOrchestrator.getBackupStatus();
        const latest = status.last_backup;
        return {
            latest_backup_at: latest ? latest.created_at : null,
            backup_status: status.backup_health || "not_configured",
            retention_count: retentionCount,
            file_count: status.total_backups,
            encrypted: Boolean(latest && latest.encrypted),
            remote_upload_status: latest ? latest.remote_upload_status : null,
            disaster_recovery_ready: Boolean(status.disaster_recovery && status.disaster_recovery.ready)
        };
    } catch (_) { /* fall through */ }
    const backupDir = process.env.BACKUP_PATH
        || process.env.BACKUP_DIR
        || path.join(__dirname, "..", "..", "..", "backups");
    try {
        if (fs.existsSync(backupDir) && fs.statSync(backupDir).isDirectory()) {
            const files = fs.readdirSync(backupDir)
                .map((name) => {
                    const abs = path.join(backupDir, name);
                    const st = fs.statSync(abs);
                    return { name, mtime: st.mtime };
                })
                .filter((f) => f.mtime)
                .sort((a, b) => b.mtime - a.mtime);
            if (files.length) {
                return {
                    latest_backup_at: files[0].mtime.toISOString(),
                    backup_status: "unverified",
                    retention_count: retentionCount,
                    file_count: files.length
                };
            }
        }
    } catch (_) { /* fall through to mock */ }
    return {
        latest_backup_at: null,
        backup_status: "not_configured",
        retention_count: retentionCount,
        mock: true
    };
}

async function getReadiness() {
    const redis = await checkRedis();
    const meili = await checkMeilisearch();
    const appUrl = process.env.APP_URL || process.env.SITE_URL || "";
    const ssl_configured = Boolean(
        String(appUrl).startsWith("https://")
        || (process.env.SSL_CERT && process.env.SSL_KEY)
        || (process.env.SSL_CERT_PATH && process.env.SSL_KEY_PATH)
        || process.env.SSL_CONFIGURED === "true"
    );
    return {
        ssl_configured,
        redis_available: redis.status === "ok",
        meilisearch_available: meili.status === "ok",
        smtp_configured: Boolean(process.env.SMTP_HOST),
        meta_token_present: Boolean(process.env.META_ADS_ARCHIVE_TOKEN),
        google_key_present: Boolean(process.env.GOOGLE_ADS_TRANSPARENCY_KEY || process.env.GOOGLE_ADS_TRANSPARENCY_API_KEY)
    };
}

module.exports = {
    STARTED_AT,
    getHealth,
    getMetrics,
    getBackups,
    getReadiness,
    checkDatabase,
    checkRedis,
    checkMeilisearch,
    tableCount
};
