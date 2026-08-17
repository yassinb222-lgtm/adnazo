const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Populating advertiser analytics data...');

try {
    // Get all advertisers
    const advertisers = db.prepare('SELECT id FROM advertisers').all();
    
    if (advertisers.length === 0) {
        console.log('No advertisers found.');
        return;
    }
    
    console.log(`Found ${advertisers.length} advertisers\n`);
    
    let updatedCount = 0;
    
    advertisers.forEach(advertiser => {
        // Calculate metrics from ads table
        const metrics = db.prepare(`
            SELECT 
                COUNT(*) as total_ads,
                COALESCE(SUM(views), 0) as total_views,
                COALESCE(SUM(clicks), 0) as total_clicks,
                COALESCE(SUM(favorites), 0) as total_favorites
            FROM ads
            WHERE advertiser_id = ?
        `).get(advertiser.id);
        
        // Upsert into advertiser_analytics table
        const upsert = db.prepare(`
            INSERT INTO advertiser_analytics (
                advertiser_id, total_ads, total_views, 
                total_clicks, total_favorites, created_at
            )
            VALUES (?, ?, ?, ?, ?, datetime('now'))
            ON CONFLICT(advertiser_id) DO UPDATE SET
                total_ads = excluded.total_ads,
                total_views = excluded.total_views,
                total_clicks = excluded.total_clicks,
                total_favorites = excluded.total_favorites,
                created_at = excluded.created_at
        `);
        
        upsert.run(
            advertiser.id,
            metrics.total_ads || 0,
            metrics.total_views || 0,
            metrics.total_clicks || 0,
            metrics.total_favorites || 0
        );
        
        updatedCount++;
        
        if (updatedCount % 10 === 0) {
            console.log(`  Processed ${updatedCount}/${advertisers.length} advertisers...`);
        }
    });
    
    console.log(`\n✓ Successfully populated analytics for ${updatedCount} advertisers`);
    
    // Show statistics
    const stats = db.prepare(`
        SELECT 
            COUNT(*) as total_advertisers,
            SUM(total_ads) as total_ads,
            SUM(total_views) as total_views,
            SUM(total_clicks) as total_clicks,
            SUM(total_favorites) as total_favorites
        FROM advertiser_analytics
    `).get();
    
    console.log('\nAnalytics Statistics:');
    console.log(`  Total advertisers tracked: ${stats.total_advertisers}`);
    console.log(`  Total ads: ${stats.total_ads}`);
    console.log(`  Total views: ${stats.total_views}`);
    console.log(`  Total clicks: ${stats.total_clicks}`);
    console.log(`  Total favorites: ${stats.total_favorites}`);
    
    // Show sample data
    const sample = db.prepare(`
        SELECT aa.*, a.company_name
        FROM advertiser_analytics aa
        JOIN advertisers a ON aa.advertiser_id = a.id
        LIMIT 3
    `).all();
    
    console.log('\nSample Analytics Records:');
    sample.forEach(record => {
        console.log(`\n  ${record.company_name}:`);
        console.log(`    Total Ads: ${record.total_ads}`);
        console.log(`    Views: ${record.total_views}`);
        console.log(`    Clicks: ${record.total_clicks}`);
        console.log(`    Favorites: ${record.total_favorites}`);
    });
    
} catch (error) {
    console.error('Error populating analytics:', error);
} finally {
    db.close();
}