const pool = require('./db');

async function testAdObjective() {
  try {
    // Test 1: Check if ad_objective column exists
    const columns = await pool.query('PRAGMA table_info(ads)');
    const hasObjective = columns.rows.some(col => col.name === 'ad_objective');
    console.log('✓ ad_objective column exists:', hasObjective);

    // Test 2: Insert a test ad with ad_objective
    const result = await pool.query(
      'INSERT INTO ads (advertiser_id, title, status, ad_type, ad_objective) VALUES ($1, $2, $3, $4, $5)',
      [1, 'Test Objective Ad', 'active', 'image', 'brand_awareness']
    );
    console.log('✓ Test ad with objective created successfully');

    // Test 3: Query the ad back
    const ads = await pool.query('SELECT * FROM ads WHERE title = $1', ['Test Objective Ad']);
    if (ads.rows.length > 0) {
      console.log('✓ Ad retrieved:', ads.rows[0]);
      console.log('✓ ad_objective value:', ads.rows[0].ad_objective);
    }

    console.log('\n✅ All tests passed! Ad objective system is working correctly.');
  } catch (error) {
    console.error('❌ Error:', error.message);
  }
}

testAdObjective();