const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Seeding ad sources...');

const platforms = [
    { name: 'Facebook', api_url: 'https://graph.facebook.com/v18.0', status: 'active' },
    { name: 'Instagram', api_url: 'https://graph.instagram.com/v18.0', status: 'active' },
    { name: 'TikTok', api_url: 'https://open-api.tiktok.com', status: 'active' },
    { name: 'YouTube', api_url: 'https://www.googleapis.com/youtube/v3', status: 'active' },
    { name: 'LinkedIn', api_url: 'https://api.linkedin.com/v2', status: 'active' },
    { name: 'Pinterest', api_url: 'https://api.pinterest.com/v1', status: 'active' },
    { name: 'Snapchat', api_url: 'https://adsapi.snapchat.com/v1', status: 'active' },
    { name: 'X', api_url: 'https://api.twitter.com/2', status: 'active' }
];

try {
    // Check if platforms already exist
    const count = db.prepare('SELECT COUNT(*) as cnt FROM ad_sources').get();
    
    if (count.cnt > 0) {
        console.log(`Ad sources already seeded (${count.cnt} platforms exist)`);
        console.log('Clearing existing data to re-seed...');
        db.prepare('DELETE FROM ad_sources').run();
    }
    
    const insert = db.prepare(`
        INSERT INTO ad_sources (name, api_url, status)
        VALUES (?, ?, ?)
    `);
    
    platforms.forEach(platform => {
        insert.run(
            platform.name,
            platform.api_url,
            platform.status
        );
        console.log(`  ✓ Added ${platform.name}`);
    });
    
    console.log(`\n✓ Successfully seeded ${platforms.length} ad sources`);
    
    // Verify the data
    const sources = db.prepare('SELECT * FROM ad_sources').all();
    console.log('\nAd sources in database:');
    sources.forEach(source => {
        console.log(`  - ${source.name} (${source.api_url}) - ${source.status}`);
    });
    
} catch (error) {
    console.error('Error seeding ad sources:', error);
} finally {
    db.close();
}