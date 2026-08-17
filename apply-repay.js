const db = require('./db');

async function applyRecreatePayments() {
    console.log('=== Recreating Payments Table ===\n');
    
    try {
        // Drop existing table
        await db.query('DROP TABLE IF EXISTS payments');
        console.log('✓ Dropped existing payments table');
        
        // Create new table with exact schema
        await db.query(`
            CREATE TABLE payments (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                subscription_id INTEGER,
                amount DECIMAL(10,2),
                currency VARCHAR(10),
                provider VARCHAR(50),
                transaction_id VARCHAR(255),
                status VARCHAR(30),
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created payments table with new schema');
        
        // Create indexes
        const indexes = [
            'CREATE INDEX IF NOT EXISTS idx_payments_user_id ON payments(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_payments_subscription_id ON payments(subscription_id)',
            'CREATE INDEX IF NOT EXISTS idx_payments_provider ON payments(provider)',
            'CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)',
            'CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at)'
        ];
        
        for (const sql of indexes) {
            await db.query(sql);
        }
        console.log('✓ Created all indexes');
        
        // Verify the table
        console.log('\n=== Migration Summary ===');
        const tableInfo = await db.query("PRAGMA table_info(payments)");
        console.log('\nTable structure:');
        tableInfo.rows.forEach(col => {
            console.log(`  ${col.name} ${col.type} ${col.notnull ? 'NOT NULL' : ''} ${col.pk ? 'PRIMARY KEY' : ''} ${col.dflt_value ? 'DEFAULT ' + col.dflt_value : ''}`);
        });
        
        console.log('\n✓ Payments table recreated successfully!');
        
    } catch (err) {
        console.error('Error recreating payments table:', err.message);
        throw err;
    }
}

applyRecreatePayments()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });