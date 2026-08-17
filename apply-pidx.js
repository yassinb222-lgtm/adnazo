const db = require('./db');

async function applyPaymentsUserIndex() {
    console.log('=== Creating Payments User Index ===\n');
    
    try {
        // Create index
        await db.query('CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id)');
        console.log('✓ Created idx_payments_user index on payments(user_id)');
        
        // Verify the index exists
        const result = await db.query("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_payments_user'");
        if (result.rows.length > 0) {
            console.log('\n✓ Index idx_payments_user created successfully!');
        } else {
            console.log('\n✗ Index not found');
        }
        
    } catch (err) {
        console.error('Error creating index:', err.message);
        throw err;
    }
}

applyPaymentsUserIndex()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });