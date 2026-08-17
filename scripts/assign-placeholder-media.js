#!/usr/bin/env node
/**
 * Placeholder Media Assignment Script
 * Finds ads and products with missing image_url values
 * and assigns placeholder images automatically.
 *
 * - Ads:     https://picsum.photos/800/600
 * - Products: https://picsum.photos/600/600
 *
 * Usage:
 *   node scripts/assign-placeholder-media.js
 */

const path = require('path');
const Database = require('better-sqlite3');
const {
  AD_PLACEHOLDER,
  PRODUCT_PLACEHOLDER
} = require(path.join(__dirname, '..', 'src', 'placeholder-media'));

// ── Connect to database ──────────────────────────────────────────────
const db = new Database(path.join(__dirname, '..', 'adsmarket.db'));
db.pragma('journal_mode = WAL');

console.log('🖼️  Placeholder Media Assignment');
console.log('   Database: adsmarket.db');
console.log(`   Ad placeholder:      ${AD_PLACEHOLDER}`);
console.log(`   Product placeholder: ${PRODUCT_PLACEHOLDER}`);
console.log('');

// ── Ads ──────────────────────────────────────────────────────────────
console.log('── Ads ──');

// Count ads with missing image_url
const adsMissing = db.prepare(`
  SELECT COUNT(*) as count FROM ads
  WHERE image_url IS NULL OR image_url = '' OR TRIM(image_url) = ''
`).get();
console.log(`  Ads with missing image_url: ${adsMissing.count}`);

if (adsMissing.count > 0) {
  const updateAds = db.prepare(`
    UPDATE ads SET image_url = ?
    WHERE image_url IS NULL OR image_url = '' OR TRIM(image_url) = ''
  `);
  const result = updateAds.run(AD_PLACEHOLDER);
  console.log(`  ✅ Updated ${result.changes} ads with placeholder image.`);
} else {
  console.log('  ✅ All ads already have image_url set.');
}

// ── Products ─────────────────────────────────────────────────────────
console.log('\n── Products ──');

// Count products with missing image_url
const productsMissing = db.prepare(`
  SELECT COUNT(*) as count FROM products
  WHERE image_url IS NULL OR image_url = '' OR TRIM(image_url) = ''
`).get();
console.log(`  Products with missing image_url: ${productsMissing.count}`);

if (productsMissing.count > 0) {
  const updateProducts = db.prepare(`
    UPDATE products SET image_url = ?
    WHERE image_url IS NULL OR image_url = '' OR TRIM(image_url) = ''
  `);
  const result = updateProducts.run(PRODUCT_PLACEHOLDER);
  console.log(`  ✅ Updated ${result.changes} products with placeholder image.`);
} else {
  console.log('  ✅ All products already have image_url set.');
}

// ── Verification ─────────────────────────────────────────────────────
console.log('\n' + '═'.repeat(60));
console.log('📊 VERIFICATION REPORT');
console.log('═'.repeat(60));

const adsTotal = db.prepare('SELECT COUNT(*) as count FROM ads').get();
const adsWithImage = db.prepare(`
  SELECT COUNT(*) as count FROM ads
  WHERE image_url IS NOT NULL AND image_url != '' AND TRIM(image_url) != ''
`).get();
const adsPlaceholder = db.prepare(`
  SELECT COUNT(*) as count FROM ads WHERE image_url = ?
`).get(AD_PLACEHOLDER);
console.log(`  Ads total:           ${adsTotal.count}`);
console.log(`  Ads with image:      ${adsWithImage.count}`);
console.log(`  Ads with placeholder: ${adsPlaceholder.count}`);

const productsTotal = db.prepare('SELECT COUNT(*) as count FROM products').get();
const productsWithImage = db.prepare(`
  SELECT COUNT(*) as count FROM products
  WHERE image_url IS NOT NULL AND image_url != '' AND TRIM(image_url) != ''
`).get();
const productsPlaceholder = db.prepare(`
  SELECT COUNT(*) as count FROM products WHERE image_url = ?
`).get(PRODUCT_PLACEHOLDER);
console.log(`  Products total:           ${productsTotal.count}`);
console.log(`  Products with image:      ${productsWithImage.count}`);
console.log(`  Products with placeholder: ${productsPlaceholder.count}`);

console.log('\n✅ Placeholder media assignment complete!');
console.log('═'.repeat(60));