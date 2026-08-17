/**
 * Phase C — Performance indexes (additive, SQLite).
 */
const { db } = require('../../db');

function tableExists(table) {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table);
}

function indexExists(name) {
  return !!db.prepare("SELECT name FROM sqlite_master WHERE type='index' AND name=?").get(name);
}

function applyPhaseCIndexes() {
  const added = [];
  const specs = [
    ['ads', 'idx_ads_status_created', 'CREATE INDEX IF NOT EXISTS idx_ads_status_created ON ads(status, created_at DESC)'],
    ['ads', 'idx_ads_country_city', 'CREATE INDEX IF NOT EXISTS idx_ads_country_city ON ads(country, city)'],
    ['ads', 'idx_ads_category_brand', 'CREATE INDEX IF NOT EXISTS idx_ads_category_brand ON ads(category, brand)'],
    ['ads', 'idx_ads_advertiser_status', 'CREATE INDEX IF NOT EXISTS idx_ads_advertiser_status ON ads(advertiser_id, status)'],
    ['ads', 'idx_ads_platform_status', 'CREATE INDEX IF NOT EXISTS idx_ads_platform_status ON ads(platform, status)'],
    ['favorites', 'idx_favorites_user_ad', 'CREATE INDEX IF NOT EXISTS idx_favorites_user_ad ON favorites(user_id, ad_id)'],
    ['messages', 'idx_messages_conversation_created', 'CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at DESC)'],
    ['orders', 'idx_orders_user_status', 'CREATE INDEX IF NOT EXISTS idx_orders_user_status ON orders(user_id, status)'],
    ['payments', 'idx_payments_user_created', 'CREATE INDEX IF NOT EXISTS idx_payments_user_created ON payments(user_id, created_at DESC)'],
  ];

  for (const [table, name, sql] of specs) {
    if (!tableExists(table)) continue;
    if (indexExists(name)) continue;
    try {
      db.exec(sql);
      added.push(name);
    } catch (_) {
      // column mismatch on legacy schema — skip safely
    }
  }

  return { added };
}

module.exports = { applyPhaseCIndexes };
