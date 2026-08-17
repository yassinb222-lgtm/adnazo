const db = require('./db');

async function applyPaymentsStatusIndex() {
    console.log('=== Creating Payments Status Index ===\n');
    
    try {
        // Create index
        await db.query('CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)');
        console.log('✓ Created idx_payments_status index on payments(status)');
        
        // Verify the index exists
        const result = await db.query("SELECT name FROM sqlite_master WHERE type='index' AND name='idx_payments_status'");
        if (result.rows.length > 0) {
            console.log('\n✓ Index idx_payments_status created successfully!');
        } else {
            console.log('\n✗ Index not found');
        }
        
    } catch (err) {
        console.error('Error creating index:', err.message);
        throw err;
    }
}

applyPaymentsStatusIndex()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });