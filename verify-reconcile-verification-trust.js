// Phase 8.25 — Verification Script
const { db } = require('./db');

const required = {
  verification_requests: ['id','user_id','verification_type','document_url','status','admin_notes','created_at','reviewed_by','level','deleted_at','reviewed_at','rejection_reason','advertiser_id','company_name','commercial_register','tax_number','national_id','passport_number','company_certificate','documents','verification_level','submitted_at'],
  verification_documents: ['id','request_id','user_id','document_type','document_url','status','created_at','verification_request_id','file_path','document_hash','expires_at','deleted_at'],
  trust_scores: ['id','user_id','score','verified','followers','active_ads','reports_count','updated_at','advertiser_id','trust_score','average_rating','review_count','verification_bonus','account_age_bonus','ads_quality_score','fraud_penalty','calculated_at']
};

let allOk = true;
for (const [table, cols] of Object.entries(required)) {
  const live = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  const missing = cols.filter(c => !live.includes(c));
  const count = db.prepare(`SELECT COUNT(*) c FROM ${table}`).get().c;
  console.log(`=== ${table} === rows=${count} cols=${live.length} missing=${missing.length ? missing.join(',') : 'NONE'}`);
  if (missing.length) allOk = false;
}

// Check indexes
const idx = ['idx_vreq_advertiser','idx_vdoc_request_v2','idx_ts_advertiser'];
for (const i of idx) {
  const found = db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name=?").get(i);
  console.log(`INDEX ${i}: ${found ? 'OK' : 'MISSING'}`);
  if (!found) allOk = false;
}

console.log(`\nVerification: ${allOk ? 'ALL PASS' : 'FAILURES DETECTED'}`);