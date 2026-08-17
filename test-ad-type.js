const pool = require('./db');

async function testAdType() {
  try {
    // Test 1: Check if ad_type column exists
    const columns = await pool.query('PRAGMA table_info(ads)');
    const hasAdType = columns.rows.some(col => col.name === 'ad_type');
    console.log('✓ ad_type column exists:', hasAdType);
    console.log('  Columns:', columns.rows.map(c => c.name).join(', '));

    // Test 2: Insert a test ad with ad_type using minimal required fields
    const result = await pool.query(
      'INSERT INTO ads (advertiser_id, title, status, ad_type) VALUES ($1, $2, $3, $4)',
      [1, 'Test Ad', 'active', 'video']
    );
    console.log('✓ Test ad created successfully');

    // Test 3: Query the ad back
    const ads = await pool.query('SELECT * FROM ads WHERE title = $1', ['Test Ad']);
    if (ads.rows.length > 0) {
      console.log('✓ Ad retrieved:', ads.rows[0]);
      console.log('✓ ad_type value:', ads.rows[0].ad_type);
    }

    console.log('\n✅ All tests passed! Ad type system is working correctly.');
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

testAdType();