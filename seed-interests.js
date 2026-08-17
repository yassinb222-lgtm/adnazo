const db = require('./db');

async function seedInterests() {
    console.log('=== Seeding Interests Table ===\n');
    
    const interests = [
        'Technology', 'Smartphones', 'Gaming', 'Cars', 'Motorcycles',
        'Real Estate', 'Travel', 'Hotels', 'Restaurants', 'Fashion',
        'Shoes', 'Beauty', 'Health', 'Fitness', 'Education',
        'Online Courses', 'Business', 'Finance', 'Investing', 'Cryptocurrency',
        'Sports', 'Football', 'Basketball', 'Movies', 'Music',
        'Books', 'Pets', 'Children', 'Parents', 'Photography',
        'Home Decor', 'Furniture', 'Food', 'Electronics', 'Artificial Intelligence'
    ];
    
    try {
        let inserted = 0;
        let skipped = 0;
        
        for (const name of interests) {
            // Check if interest already exists
            const existing = await db.query('SELECT id FROM interests WHERE name = $1', [name]);
            if (existing.rows.length > 0) {
                skipped++;
                continue;
            }
            
            await db.query('INSERT INTO interests (name) VALUES ($1)', [name]);
            inserted++;
        }
        
        console.log(`✓ Inserted ${inserted} interests`);
        console.log(`✓ Skipped ${skipped} existing interests`);
        
        // Verify the data
        const countResult = await db.query('SELECT COUNT(*) as count FROM interests');
        console.log(`\nTotal interests in table: ${countResult.rows[0].count}`);
        
        // Show all interests
        const allInterests = await db.query('SELECT id, name FROM interests ORDER BY id');
        console.log('\nAll interests:');
        allInterests.rows.forEach(row => {
            console.log(`  ${row.id}. ${row.name}`);
        });
        
        console.log('\n✓ Interests seeded successfully!');
        
    } catch (err) {
        console.error('Error seeding interests:', err.message);
        throw err;
    }
}

seedInterests()
    .then(() => {
        console.log('\nDone!');
        process.exit(0);
    })
    .catch((err) => {
        console.error('Fatal error:', err);
        process.exit(1);
    });