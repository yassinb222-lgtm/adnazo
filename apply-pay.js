const db = require('./db');

async function applyPaymentSystem() {
    console.log('=== Applying Payment System Migration ===\n');
    
    try {
        // Create invoices table
        await db.query(`
            CREATE TABLE IF NOT EXISTS invoices (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                invoice_number VARCHAR(50) UNIQUE NOT NULL,
                user_id INTEGER NOT NULL,
                subscription_id INTEGER,
                plan_id INTEGER,
                amount DECIMAL(10,2) NOT NULL,
                currency VARCHAR(10) DEFAULT 'MAD',
                status VARCHAR(30) DEFAULT 'pending',
                payment_method VARCHAR(50),
                provider VARCHAR(50),
                provider_payment_id VARCHAR(255),
                issued_at DATETIME DEFAULT CURRENT_TIMESTAMP,
                due_date DATETIME,
                paid_at DATETIME,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created invoices table');

        // Create payment providers table
        await db.query(`
            CREATE TABLE IF NOT EXISTS payment_providers (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name VARCHAR(50) UNIQUE NOT NULL,
                display_name VARCHAR(100),
                api_key VARCHAR(255),
                api_secret VARCHAR(255),
                is_active BOOLEAN DEFAULT 1,
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created payment_providers table');

        // Seed payment providers
        const providers = [
            ['stripe', 'Stripe'],
            ['paypal', 'PayPal'],
            ['cmi', 'CMI Morocco']
        ];
        for (const provider of providers) {
            await db.query(
                'INSERT OR IGNORE INTO payment_providers (name, display_name, is_active) VALUES ($1, $2, 1)',
                provider
            );
        }
        console.log('✓ Seeded payment providers');

        // Add provider column to payments table
        const paymentsInfo = await db.query("PRAGMA table_info(payments)");
        const hasProvider = paymentsInfo.rows.some((col) => col.name === "provider");
        if (!hasProvider) {
            await db.query('ALTER TABLE payments ADD COLUMN provider VARCHAR(50)');
            console.log('✓ Added provider column to payments table');
        }

        // Create indexes (only for columns that exist)
        const indexStatements = [
            'CREATE INDEX IF NOT EXISTS idx_invoices_user_id ON invoices(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_invoices_subscription_id ON invoices(subscription_id)',
            'CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status)',
            'CREATE INDEX IF NOT EXISTS idx_invoices_created_at ON invoices(created_at)'
        ];
        
        // Only add payment indexes if provider column exists
        if (hasProvider) {
            indexStatements.push(
                'CREATE INDEX IF NOT EXISTS idx_payments_provider ON payments(provider)',
                'CREATE INDEX IF NOT EXISTS idx_payments_status ON payments(status)',
                'CREATE INDEX IF NOT EXISTS idx_payments_created_at ON payments(created_at)'
            );
        }
        
        for (const sql of indexStatements) {
            await db.query(sql);
        }
        console.log('✓ Created all indexes');

        console.log('\n=== Migration Summary ===');
        const tables = await db.query("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('invoices', 'payment_providers')");
        tables.rows.forEach(row => console.log(`✓ ${row.name} table exists`));

        console.log('\n✓ Payment system migration applied successfully!');
    } catch (err) {
        console.error('Error applying payment system:', err.message);
        throw err;
    }
}

applyPaymentSystem()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });