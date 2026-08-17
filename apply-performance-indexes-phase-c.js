/**
 * Apply Phase C performance indexes.
 * Run: node apply-performance-indexes-phase-c.js
 */
const { applyPhaseCIndexes } = require('./src/performance/phase-c-indexes');

try {
  const result = applyPhaseCIndexes();
  if (result.added.length === 0) {
    console.log('Phase C indexes already applied.');
  } else {
    console.log('Phase C indexes applied:');
    result.added.forEach((name) => console.log(`  + ${name}`));
  }
  process.exit(0);
} catch (err) {
  console.error('Phase C index apply failed:', err.message);
  process.exit(1);
}
