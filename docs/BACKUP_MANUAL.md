# Backup Manual

This is the maintained backup and disaster-recovery document for the current SQLite architecture.

## Backup Architecture

```
Application
  → SQLite file (authoritative: DATABASE_PATH / adsmarket.db)
  → better-sqlite3 backup() consistent snapshot
  → PRAGMA integrity_check on the snapshot
  → AES-256-GCM encryption
  → SHA-256 checksum of the encrypted artifact
  → local copy in BACKUP_DIR (operational only)
  → S3-compatible off-site upload
```

Disaster-recovery success is **only** claimed after the off-site upload succeeds. A local file on the application disk is not an off-site backup.

### Implemented vs configured vs operator-installed vs tested

| Mechanism | Status |
|-----------|--------|
| Encrypted consistent SQLite backup in `src/production/backup-orchestrator.js` | **Implemented** |
| In-process daily job `node-cron` `0 2 * * *` in `server.js` | **Implemented** (runs only while the Node process is up) |
| Host crontab template `deployment/templates/backup.cron.template` | **Operator-installed** (not installed by application start) |
| Shell wrapper `deployment/templates/backup.sh.template` | **Operator-installed** |
| Off-site S3-compatible upload | **Implemented**; **required at production startup** via `BACKUP_S3_*` |
| Restore drill (temp DB, no live overwrite) | **Implemented** and covered by automated tests |
| Live database replace | **Implemented** behind `BACKUP_ALLOW_LIVE_RESTORE=true`; **not tested** against a production host |
| Real cloud bucket upload from this repository CI | **Not tested** (S3 client path is tested with a mock/filesystem provider) |

## Restore Procedure

1. Identify the backup name (`npm run backup` / `GET /api/production/backups` as a live admin).
2. Ensure `BACKUP_ENCRYPTION_KEY` on the recovery host matches the key used to create the backup.
3. If the application host is gone, configure `BACKUP_S3_*` and download via the restore drill (the drill fetches from off-site when the local file is missing).
4. Verify checksum of the encrypted artifact.
5. Decrypt (AES-256-GCM authentication tag must succeed).
6. Run `PRAGMA integrity_check` on the decrypted SQLite file.
7. Run application-level count checks (users, ads, …). Counts only; no row contents.
8. Only after the drill passes, stop the application and run a live restore:

```bash
BACKUP_ALLOW_LIVE_RESTORE=true node scripts/backup-cli.js restore-live <backup-name>
```

The live restore writes a staged file, re-checks integrity, copies the current database aside, then replaces `DATABASE_PATH`. It will not overwrite the live database if integrity fails.

## Restore Drill

Does **not** modify the live database.

```bash
node scripts/backup-cli.js drill <backup-name>
# or
npm run backup:drill -- <backup-name>
```

Live admin HTTP: `POST /api/production/backup/restore-drill` with `{ "name": "<backup-name>" }`.

## Disaster Recovery (host loss)

See `docs/DISASTER_RECOVERY.md`.

## RPO / RTO

- **RPO:** up to **24 hours** for the default daily 02:00 UTC job, unless an operator takes extra snapshots. This is a schedule-based target, not a continuous replica.
- **RTO:** **tens of minutes** for a typical SQLite file after the recovery host, secrets, and off-site credentials are available. Automated restore-drill duration is measured in tests (seconds on a small database). A full host rebuild is longer and operator-dependent.

## Key Management

- Algorithm: **AES-256-GCM**
- Key: 32 bytes, `BACKUP_ENCRYPTION_KEY` as 64 hex characters (or base64)
- Generate: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
- Store the key in the host secret mechanism (environment / secret manager). Never commit it.
- Rotation: create a new key, keep the old key available until every retained backup is rewritten or expired. Restoring an old backup requires the key that encrypted it.
- Missing key: backup **fails closed** (not successful). Production **startup** also fails if the key or off-site S3 credentials are missing.

## Retention

Default **30 days** (`BACKUP_RETENTION_DAYS`).

- Local: encrypted artifacts and metadata older than 30 days are deleted.
- Remote: off-site objects older than 30 days are deleted after a successful upload.
- The newest known **valid** backup is never deleted by retention, even if it is older than 30 days.
- Incomplete `.tmp` files are removed.
- Failed backups are not marked successful.

## Failure Alerts

- Scheduled job logs `[Backup] Scheduled backup failed: …` and throws.
- `GET /api/admin/system/backups` reports `backup_status`: `ok` | `local_only` | `failed` | `unverified` | `not_configured`.
- `disaster_recovery_ready` is true only after a verified off-site upload.
- Operators must watch process logs / log files (`/var/log/adnazo-backup.log` if the host cron wrapper is installed).

## Limitations

- Uploads/media are not part of the SQLite disaster-recovery artifact.
- Socket.IO in-memory state is not backed up.
- Off-site upload to a real vendor bucket from this workspace was not executed.
- Live replace of a production database on a real host was not executed.
- In-process cron does not run if the Node process is down at 02:00 UTC; install the host cron template for that case.
