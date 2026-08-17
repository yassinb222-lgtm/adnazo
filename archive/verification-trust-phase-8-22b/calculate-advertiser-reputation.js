const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Calculating advertiser reputation scores...');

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
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_ads,
                COALESCE(SUM(views), 0) as total_views,
                COALESCE(SUM(clicks), 0) as total_clicks,
                COALESCE(SUM(favorites), 0) as total_favorites
            FROM ads
            WHERE advertiser_id = ?
        `).get(advertiser.id);
        
        // Calculate reputation score
        // Formula: weighted sum of metrics
        // - Each ad: 10 points
        // - Each active ad: 20 points bonus
        // - Each view: 0.1 points
        // - Each click: 1 point
        // - Each favorite: 2 points
        let reputationScore = 0;
        
        if (metrics.total_ads > 0) {
            reputationScore = Math.floor(
                (metrics.total_ads * 10) +
                (metrics.active_ads * 20) +
                (metrics.total_views * 0.1) +
                (metrics.total_clicks * 1) +
                (metrics.total_favorites * 2)
            );
        }
        
        // Upsert into advertiser_reputation table
        const upsert = db.prepare(`
            INSERT INTO advertiser_reputation (
                advertiser_id, total_ads, active_ads, total_views, 
                total_clicks, total_favorites, reputation_score, 
                last_calculated, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
            ON CONFLICT(advertiser_id) DO UPDATE SET
                total_ads = excluded.total_ads,
                active_ads = excluded.active_ads,
                total_views = excluded.total_views,
                total_clicks = excluded.total_clicks,
                total_favorites = excluded.total_favorites,
                reputation_score = excluded.reputation_score,
                last_calculated = excluded.last_calculated,
                updated_at = excluded.updated_at
        `);
        
        upsert.run(
            advertiser.id,
            metrics.total_ads || 0,
            metrics.active_ads || 0,
            metrics.total_views || 0,
            metrics.total_clicks || 0,
            metrics.total_favorites || 0,
            reputationScore
        );
        
        // Also update the reputation_score on the advertisers table
        db.prepare('UPDATE advertisers SET reputation_score = ? WHERE id = ?').run(reputationScore, advertiser.id);
        
        updatedCount++;
        
        if (updatedCount % 10 === 0) {
            console.log(`  Processed ${updatedCount}/${advertisers.length} advertisers...`);
        }
    });
    
    console.log(`\n✓ Successfully calculated reputation for ${updatedCount} advertisers`);
    
    // Show statistics
    const stats = db.prepare(`
        SELECT 
            COUNT(*) as total_advertisers,
            AVG(reputation_score) as avg_score,
            MAX(reputation_score) as max_score,
            MIN(reputation_score) as min_score
        FROM advertiser_reputation
    `).get();
    
    console.log('\nReputation Statistics:');
    console.log(`  Total advertisers: ${stats.total_advertisers}`);
    console.log(`  Average score: ${Math.round(stats.avg_score)}`);
    console.log(`  Highest score: ${stats.max_score}`);
    console.log(`  Lowest score: ${stats.min_score}`);
    
    // Show top 5 advertisers
    const topAdvertisers = db.prepare(`
        SELECT ar.*, a.company_name
        FROM advertiser_reputation ar
        JOIN advertisers a ON ar.advertiser_id = a.id
        ORDER BY ar.reputation_score DESC
        LIMIT 5
    `).all();
    
    console.log('\nTop 5 Advertisers by Reputation:');
    topAdvertisers.forEach((adv, index) => {
        console.log(`\n  ${index + 1}. ${adv.company_name}`);
        console.log(`     Score: ${adv.reputation_score}`);
        console.log(`     Total Ads: ${adv.total_ads} (Active: ${adv.active_ads})`);
        console.log(`     Views: ${adv.total_views} | Clicks: ${adv.total_clicks} | Favorites: ${adv.total_favorites}`);
    });
    
} catch (error) {
    console.error('Error calculating reputation:', error);
} finally {
    db.close();
}