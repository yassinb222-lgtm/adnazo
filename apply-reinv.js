const db = require('./db');

async function applyRecreateInvoices() {
    console.log('=== Recreating Invoices Table ===\n');
    
    try {
        // Drop existing table
        await db.query('DROP TABLE IF EXISTS invoices');
        console.log('✓ Dropped existing invoices table');
        
        // Create new table with exact schema
        await db.query(`
            CREATE TABLE invoices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                payment_id INTEGER,
                invoice_number VARCHAR(100),
                amount DECIMAL(10,2),
                status VARCHAR(30),
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created invoices table with new schema');
        
        // Create indexes
        const indexes = [
            'CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON invoices(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_invoices_payment_id ON invoices(payment_id)',
            'CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status)',
            'CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at)'
        ];
        
        for (const sql of indexes) {
            await db.query(sql);
        }
        console.log('✓ Created all indexes');
        
        // Verify the table
        console.log('\n=== Migration Summary ===');
        const tableInfo = await db.query("PRAGMA table_info(invoices)");
        console.log('\nTable structure:');
        tableInfo.rows.forEach(col => {
            console.log(`  ${col.name} ${col.type} ${col.notnull ? 'NOT NULL' : ''} ${col.pk ? 'PRIMARY KEY' : ''} ${col.dflt_value ? 'DEFAULT ' + col.dflt_value : ''}`);
        });
        
        console.log('\n✓ Invoices table recreated successfully!');
        
    } catch (err) {
        console.error('Error recreating invoices table:', err.message);
        throw err;
    }
}

applyRecreateInvoices()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });