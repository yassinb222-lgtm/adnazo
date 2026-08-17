// Phase 8.25 — Additive-Only Schema Reconciliation Apply Script
const { db } = require('./db');
const path = require('path');
const fs = require('fs');

// Backup first
const backup = path.join(__dirname, 'adsmarket.db.bak-8_25');
if (!fs.existsSync(backup)) fs.copyFileSync('adsmarket.db', backup);
console.log('Backup created:', backup);

// Column definitions per table: [table, column, type]
const additions = [
  ['verification_requests','advertiser_id','INTEGER'],
  ['verification_requests','company_name','VARCHAR(255)'],
  ['verification_requests','commercial_register','TEXT'],
  ['verification_requests','tax_number','VARCHAR(50)'],
  ['verification_requests','national_id','VARCHAR(50)'],
  ['verification_requests','passport_number','VARCHAR(50)'],
  ['verification_requests','company_certificate','TEXT'],
  ['verification_requests','documents','TEXT'],
  ['verification_requests','verification_level','VARCHAR(20)'],
  ['verification_requests','submitted_at','DATETIME'],
  ['verification_documents','verification_request_id','INTEGER'],
  ['verification_documents','file_path','TEXT'],
  ['verification_documents','document_hash','TEXT'],
  ['verification_documents','expires_at','DATETIME'],
  ['verification_documents','deleted_at','DATETIME'],
  ['trust_scores','advertiser_id','INTEGER'],
  ['trust_scores','trust_score','INTEGER'],
  ['trust_scores','average_rating','REAL'],
  ['trust_scores','review_count','INTEGER'],
  ['trust_scores','verification_bonus','INTEGER'],
  ['trust_scores','account_age_bonus','INTEGER'],
  ['trust_scores','ads_quality_score','INTEGER'],
  ['trust_scores','fraud_penalty','INTEGER'],
  ['trust_scores','calculated_at','DATETIME']
];

let added = 0;
for (const [table, col, type] of additions) {
  try {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
    if (!cols.includes(col)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`);
      console.log(`ADDED ${table}.${col} ${type}`);
      added++;
    } else {
      console.log(`SKIP ${table}.${col} (exists)`);
    }
  } catch (e) { console.log(`ERROR ${table}.${col}: ${e.message}`); }
}

// Indexes (additive only)
const indexes = [
  'CREATE INDEX IF NOT EXISTS idx_vreq_advertiser ON verification_requests(advertiser_id)',
  'CREATE INDEX IF NOT EXISTS idx_vdoc_request_v2 ON verification_documents(verification_request_id)',
  'CREATE INDEX IF NOT EXISTS idx_ts_advertiser ON trust_scores(advertiser_id)'
];
for (const idx of indexes) { try { db.exec(idx); console.log('INDEX OK'); } catch(e){ console.log('INDEX ERROR:', e.message); } }

console.log(`\nMigration complete. Columns added: ${added}/24`);