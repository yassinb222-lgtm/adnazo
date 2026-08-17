#!/usr/bin/env node
/**
 * Backup CLI. Never prints secrets.
 *   node scripts/backup-cli.js backup [label]
 *   node scripts/backup-cli.js list
 *   node scripts/backup-cli.js drill <backup-name>
 *   node scripts/backup-cli.js restore-live <backup-name>
 */
try { require('dotenv').config(); } catch (_) { /* optional */ }

const backupOrchestrator = require('../src/production/backup-orchestrator');

async function main() {
    const [cmd, arg] = process.argv.slice(2);
    if (!cmd || cmd === 'backup') {
        const snap = await backupOrchestrator.createSnapshot(arg || 'manual');
        console.log(JSON.stringify({
            name: snap.name,
            size: snap.size,
            encrypted: snap.encrypted,
            checksum: snap.checksum,
            remote_upload_status: snap.remote_upload_status,
            disaster_recovery_ready: snap.disaster_recovery_ready,
            success: snap.success
        }, null, 2));
        if (!snap.success) process.exit(1);
        return;
    }
    if (cmd === 'list') {
        console.log(JSON.stringify(backupOrchestrator.listBackups().map((b) => ({
            name: b.name,
            size: b.size,
            created_at: b.created_at,
            remote_upload_status: b.remote_upload_status,
            disaster_recovery_ready: b.disaster_recovery_ready,
            success: b.success
        })), null, 2));
        return;
    }
    if (cmd === 'drill' || cmd === 'restore') {
        if (!arg) {
            console.error('Usage: node scripts/backup-cli.js drill <backup-name>');
            process.exit(1);
        }
        const drill = await backupOrchestrator.restoreDrill(arg);
        console.log(JSON.stringify({
            valid: drill.valid,
            backup: drill.backup,
            source: drill.source,
            tables: drill.tables,
            integrity: drill.integrity,
            application_counts: drill.application && drill.application.counts,
            duration_ms: drill.duration_ms,
            live_database_modified: false
        }, null, 2));
        return;
    }
    if (cmd === 'restore-live') {
        if (!arg) {
            console.error('Usage: BACKUP_ALLOW_LIVE_RESTORE=true node scripts/backup-cli.js restore-live <backup-name>');
            process.exit(1);
        }
        const result = await backupOrchestrator.restoreLive(arg, { confirm: 'RESTORE_LIVE_DATABASE' });
        console.log(JSON.stringify(result, null, 2));
        return;
    }
    console.error('Unknown command. Use backup | list | drill | restore-live');
    process.exit(1);
}

main().catch((err) => {
    console.error(err.message);
    process.exit(1);
});
