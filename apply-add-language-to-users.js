const db = require('./db');

async function applyAddLanguageToUsersMigration() {
    console.log('=== Applying Add Language to Users Migration ===\n');

    try {
        // Check if column exists first (SQLite doesn't support IF NOT EXISTS in ALTER TABLE)
        const tableInfo = await db.query("PRAGMA table_info(users)");
        const hasLanguage = tableInfo.rows.some((col) => col.name === "language");

        if (!hasLanguage) {
            // Add language column
            await db.query(`
                ALTER TABLE users ADD COLUMN language VARCHAR(10) DEFAULT 'ar'
            `);
            console.log('✓ Added language column to users table');
        } else {
            console.log('✓ language column already exists');
        }

        // Create index
        await db.query(`
            CREATE INDEX IF NOT EXISTS idx_users_language ON users(language)
        `);
        console.log('✓ Created index on language');

        // Verify the column exists
        const tableColumns = await db.query("PRAGMA table_info(users)");
        const columnExists = tableColumns.rows.some((col) => col.name === "language");

        if (columnExists) {
            console.log('\n=== Migration Summary ===');
            console.log('language column: EXISTS');

            // Count users by language
            const countResult = await db.query(`
                SELECT language, COUNT(*) as count
                FROM users
                GROUP BY language
            `);
            console.log('\nUsers by language:');
            countResult.rows.forEach(row => {
                console.log(`  ${row.language}: ${row.count} users`);
            });

            console.log('\n✓ Add language to users migration applied successfully!');
        } else {
            console.log('\n✗ Warning: language column not found after migration');
        }

    } catch (err) {
        console.error('Error applying migration:', err.message);
        throw err;
    }
}

applyAddLanguageToUsersMigration()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });
