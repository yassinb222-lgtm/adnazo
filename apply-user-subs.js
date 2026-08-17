const db = require('./db');

async function applyUserSubscriptionsMigration() {
    console.log('=== Creating User Subscriptions Table ===\n');
    
    try {
        // Create user_subscriptions table
        await db.query(`
            CREATE TABLE IF NOT EXISTS user_subscriptions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                plan_id INTEGER,
                start_date DATETIME,
                end_date DATETIME,
                status VARCHAR(30),
                created_at DATETIME DEFAULT CURRENT_TIMESTAMP
            )
        `);
        console.log('✓ Created user_subscriptions table');
        
        // Create indexes
        await db.query('CREATE INDEX IF NOT EXISTS idx_user_subscriptions_user_id ON user_subscriptions(user_id)');
        console.log('✓ Created index on user_id');
        
        await db.query('CREATE INDEX IF NOT EXISTS idx_user_subscriptions_plan_id ON user_subscriptions(plan_id)');
        console.log('✓ Created index on plan_id');
        
        await db.query('CREATE INDEX IF NOT EXISTS idx_user_subscriptions_status ON user_subscriptions(status)');
        console.log('✓ Created index on status');
        
        await db.query('CREATE INDEX IF NOT EXISTS idx_user_subscriptions_end_date ON user_subscriptions(end_date)');
        console.log('✓ Created index on end_date');
        
        // Verify the table
        console.log('\n=== Migration Summary ===');
        const tableInfo = await db.query("PRAGMA table_info(user_subscriptions)");
        console.log('\nTable structure:');
        tableInfo.rows.forEach(col => {
            console.log(`  ${col.name} ${col.type} ${col.notnull ? 'NOT NULL' : ''} ${col.pk ? 'PRIMARY KEY' : ''} ${col.dflt_value ? 'DEFAULT ' + col.dflt_value : ''}`);
        });
        
        // Count existing records
        const countResult = await db.query('SELECT COUNT(*) as count FROM user_subscriptions');
        console.log(`\nExisting records: ${countResult.rows[0].count}`);
        
        console.log('\n✓ User subscriptions table created successfully!');
        
    } catch (err) {
        console.error('Error creating user_subscriptions table:', err.message);
        throw err;
    }
}

applyUserSubscriptionsMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });