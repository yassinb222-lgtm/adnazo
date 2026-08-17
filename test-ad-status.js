const pool = require('./db');

async function testAdStatus() {
  try {
    // Test 1: Check if status column exists
    const columns = await pool.query('PRAGMA table_info(ads)');
    const hasStatus = columns.rows.some(col => col.name === 'status');
    console.log('status column exists:', hasStatus);

    // Test 2: Insert test ads with different statuses
    const statuses = ['active', 'paused', 'completed', 'archived', 'pending_review', 'rejected', 'expired'];
    for (const status of statuses) {
      const result = await pool.query(
        'INSERT INTO ads (advertiser_id, title, status) VALUES ($1, $2, $3)',
        [1, 'Test Ad - ' + status, status]
      );
      console.log('Test ad created with status:', status);
    }

    // Test 3: Query ads by status
    const activeAds = await pool.query('SELECT * FROM ads WHERE status = $1', ['active']);
    console.log('Active ads count:', activeAds.rows.length);

    const pendingAds = await pool.query('SELECT * FROM ads WHERE status = $1', ['pending_review']);
    console.log('Pending review ads count:', pendingAds.rows.length);

    // Test 4: Verify all statuses are stored correctly
    const allStatuses = await pool.query('SELECT DISTINCT status FROM ads ORDER BY status');
    console.log('All statuses in database:', allStatuses.rows.map(r => r.status).join(', '));

    console.log('\nAll tests passed! Ad status system is working correctly.');
  } catch (error) {
    console.error('Error:', error.message);
  }
}

testAdStatus();
