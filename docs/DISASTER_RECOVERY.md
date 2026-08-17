# Disaster Recovery Manual

## Recovery Objectives

- **RPO** (Recovery Point Objective): up to **24 hours** with the default daily backup. Extra manual snapshots reduce this. There is no streaming replica.
- **RTO** (Recovery Time Objective): **tens of minutes** once a clean host, `BACKUP_ENCRYPTION_KEY`, and off-site credentials are available. Rebuilding the host itself is operator-dependent and is not a measured automated number.

These numbers are based on the implemented daily schedule and the automated restore drill. They are not enterprise continuous-replication targets.

## Host-loss scenario

Assume the application host, the SQLite file, and local `BACKUPS` are gone.

### Documented operator sequence

1. Provision a clean host (Node.js 20, clone this repository, `npm install`). **DOCUMENTED, NOT TESTED** as a real VM provision in this task.
2. Configure secrets: `JWT_SECRET`, `BACKUP_ENCRYPTION_KEY`, `BACKUP_S3_*`, `DATABASE_PATH`. Production startup now **fails closed** if backup encryption or off-site credentials are missing. Never reuse a public media bucket for backups.
3. Retrieve the latest valid off-site backup (`node scripts/backup-cli.js list` after credentials are set, or download via restore drill). **TESTED** against a filesystem/mock off-site provider; **NOT TESTED** against a live vendor account from this workspace.
4. Verify checksum. **TESTED**
5. Decrypt. **TESTED**
6. Restore SQLite to a temporary file and run `PRAGMA integrity_check`. **TESTED**
7. Start the application after a live restore (`BACKUP_ALLOW_LIVE_RESTORE=true node scripts/backup-cli.js restore-live <name>`). Live replace **IMPLEMENTED**, **NOT TESTED** on a production host.
8. Verify health (`/healthz`, `/ready` or equivalent). **DOCUMENTED**
9. Verify representative counts (users, ads, …). **TESTED** in the restore drill (counts only).

```bash
# Restore drill — does not overwrite the live database
node scripts/backup-cli.js drill <backup-name>

# Live replace — only after the drill passes
BACKUP_ALLOW_LIVE_RESTORE=true node scripts/backup-cli.js restore-live <backup-name>
npm start
```

Do not copy an encrypted `.db.enc` file over `adsmarket.db`. Decrypt first via the orchestrator.

## Failure modes (fail closed)

| Failure | Result |
|---------|--------|
| Database unavailable | Backup fails; not marked successful |
| Disk full | Backup fails; tmp files cleaned |
| Off-site destination unavailable | Backup fails; not DR-ready |
| Credentials missing (and off-site required) | Backup fails |
| Encryption key missing | Backup fails |
| Checksum mismatch | Restore aborted |
| Corrupted encrypted artifact | Decrypt/auth fails; restore aborted |
| Corrupted decrypted database | `integrity_check` fails; live DB not replaced |
| Partial remote upload | Upload error; not DR-ready |
| Restore failure | Live database left unchanged |

## Security

Backup create/list/validate/restore-drill HTTP APIs require **live-admin** authorization (`requireAdmin` / current DB role). Forged admin JWTs, advertisers, and normal users are rejected. Backup files are not in the public static allow-list.
