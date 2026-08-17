/**
 * Apply Discovery Connectors Schema (Phase 17.2)
 *
 * Runs the additive connector migration (discovery_sources,
 * discovery_sync_runs, discovery_import_logs, discovery_source_health).
 */
const fs = require('fs');
const path = require('path');
const { db } = require('./db');

const MIGRATION_PATH = path.join(__dirname, 'migrations', 'create_discovery_connectors.sql');
const REQUIRED_TABLES = ['discovery_sources', 'discovery_sync_runs', 'discovery_import_logs', 'discovery_source_health'];

function tableExists(name) {
  return Boolean(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(name));
}

function apply() {
  const sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  db.exec(sql);

  const missing = REQUIRED_TABLES.filter((t) => !tableExists(t));
  if (missing.length) {
    throw new Error(`Discovery connectors schema incomplete. Missing: ${missing.join(', ')}`);
  }
  return { applied: true, tables: REQUIRED_TABLES };
}

function verify() {
  const out = {};
  for (const t of REQUIRED_TABLES) out[t] = tableExists(t);
  return out;
}

if (require.main === module) {
  try {
    const res = apply();
    console.log('Discovery connectors schema applied:', JSON.stringify(res));
    console.log('Verification:', JSON.stringify(verify()));
    process.exit(0);
  } catch (err) {
    console.error('Discovery connectors application failed:', err.message);
    process.exit(1);
  }
}

module.exports = { apply, verify, REQUIRED_TABLES };