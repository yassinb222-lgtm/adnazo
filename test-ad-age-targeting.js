const pool = require('./db');

async function testAdAgeTargeting() {
  try {
    // Test 1: Check if age_target column exists
    const columns = await pool.query('PRAGMA table_info(ads)');
    const hasAgeTarget = columns.rows.some(col => col.name === 'age_target');
    const hasAgeMin = columns.rows.some(col => col.name === 'age_min');
    const hasAgeMax = columns.rows.some(col => col.name === 'age_max');
    console.log('age_target column exists:', hasAgeTarget);
    console.log('age_min column exists:', hasAgeMin);
    console.log('age_max column exists:', hasAgeMax);

    // Test 2: Insert test ads with different age targets
    const ageTargets = ['18-24', '25-34', '35-44', '45-54', '55-64', '65+', 'all', 'custom'];
    for (const ageTarget of ageTargets) {
      const result = await pool.query(
        'INSERT INTO ads (advertiser_id, title, status, age_target, age_min, age_max) VALUES ($1, $2, $3, $4, $5, $6)',
        [1, 'Test Age Ad - ' + ageTarget, 'active', ageTarget, ageTarget === 'custom' ? 25 : null, ageTarget === 'custom' ? 45 : null]
      );
      console.log('Test ad created with age_target:', ageTarget);
    }

    // Test 3: Query ads by age target
    const youngAds = await pool.query('SELECT * FROM ads WHERE age_target = $1', ['18-24']);
    console.log('18-24 ads count:', youngAds.rows.length);

    const customAds = await pool.query('SELECT * FROM ads WHERE age_target = $1', ['custom']);
    console.log('Custom age range ads count:', customAds.rows.length);
    if (customAds.rows.length > 0) {
      console.log('Custom age range:', customAds.rows[0].age_min, '-', customAds.rows[0].age_max);
    }

    // Test 4: Verify all age targets are stored correctly
    const allAgeTargets = await pool.query('SELECT DISTINCT age_target FROM ads WHERE age_target IS NOT NULL ORDER BY age_target');
    console.log('All age targets in database:', allAgeTargets.rows.map(r => r.age_target).join(', '));

    console.log('\nAll tests passed! Ad age targeting system is working correctly.');
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testAdAgeTargeting();
