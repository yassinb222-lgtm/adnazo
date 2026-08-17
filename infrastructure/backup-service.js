// ============================================
// Adnazo Backup & Disaster Recovery Service
// Delegates database backup/restore to the encrypted orchestrator.
// ============================================

const fs = require("fs");
const path = require("path");
const logger = require("./logger");
const backupOrchestrator = require("../src/production/backup-orchestrator");

class BackupService {
    constructor() {
        this.backupDir = process.env.BACKUP_DIR || path.join(__dirname, "../backups");
        this.dbPath = process.env.DATABASE_PATH || path.join(__dirname, "../adsmarket.db");
        this.retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS || "30", 10);
        this.stats = {
            lastBackup: null,
            totalBackups: 0,
            totalSize: 0
        };
    }

    async init() {
        fs.mkdirSync(this.backupDir, { recursive: true });
        await this.updateStats();
    }

    async createBackup(type = "manual") {
        try {
            const snap = await backupOrchestrator.createSnapshot(type);
            await this.updateStats();
            logger.info("[Backup] Created encrypted backup", {
                name: snap.name,
                remote: snap.remote_upload_status,
                dr_ready: snap.disaster_recovery_ready
            });
            return {
                name: snap.name,
                path: snap.path,
                size: snap.size,
                createdAt: snap.created_at,
                checksum: snap.checksum,
                encrypted: true,
                remote_upload_status: snap.remote_upload_status,
                disaster_recovery_ready: snap.disaster_recovery_ready
            };
        } catch (err) {
            logger.error("[Backup] Failed to create backup:", err.message);
            throw err;
        }
    }

    async restoreBackup(backupName) {
        if (process.env.BACKUP_ALLOW_LIVE_RESTORE === "true") {
            return backupOrchestrator.restoreLive(backupName, { confirm: "RESTORE_LIVE_DATABASE" });
        }
        const drill = await backupOrchestrator.restoreDrill(backupName);
        logger.info("[Backup] Restore drill completed (live database not modified)", {
            backup: backupName,
            valid: drill.valid
        });
        return {
            success: true,
            backup: backupName,
            drill: true,
            live_database_modified: false,
            restoredAt: new Date().toISOString(),
            tables: drill.tables,
            application: drill.application
        };
    }

    async listBackups() {
        return backupOrchestrator.listBackups().map((b) => ({
            name: b.name,
            size: b.size,
            createdAt: b.created_at
        }));
    }

    async cleanupOldBackups() {
        backupOrchestrator.cleanupOldBackups();
    }

    async updateStats() {
        const backups = await this.listBackups();
        this.stats.totalBackups = backups.length;
        this.stats.totalSize = backups.reduce((sum, b) => sum + b.size, 0);
        this.stats.lastBackup = backups[0]?.createdAt || null;
    }

    getStats() {
        return this.stats;
    }
}

module.exports = new BackupService();
