const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));

console.log('Updating advertiser reputation metrics...');

try {
    // Get advertisers with recent ad activity
    const advertisers = db.prepare(`
        SELECT DISTINCT advertiser_id 
        FROM ads 
        WHERE updated_at >= datetime('now', '-1 day')
    `).all();
    
    if (advertisers.length === 0) {
        console.log('No advertisers with recent ad activity found.');
        return;
    }
    
    console.log(`Updating reputation for ${advertisers.length} advertisers with recent activity\n`);
    
    let updatedCount = 0;
    
    advertisers.forEach(advertiser => {
        // Calculate current metrics
        const metrics = db.prepare(`
            SELECT 
                COUNT(*) as total_ads,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_ads,
                COALESCE(SUM(views), 0) as total_views,
                COALESCE(SUM(clicks), 0) as total_clicks,
                COALESCE(SUM(favorites), 0) as total_favorites
            FROM ads
            WHERE advertiser_id = ?
        `).get(advertiser.advertiser_id);
        
        // Calculate reputation score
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
        
        // Update or insert reputation record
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
            advertiser.advertiser_id,
            metrics.total_ads || 0,
            metrics.active_ads || 0,
            metrics.total_views || 0,
            metrics.total_clicks || 0,
            metrics.total_favorites || 0,
            reputationScore
        );
        
        // Also update the reputation_score on the advertisers table
        db.prepare('UPDATE advertisers SET reputation_score = ? WHERE id = ?').run(reputationScore, advertiser.advertiser_id);
        
        updatedCount++;
    });
    
    console.log(`✓ Successfully updated reputation for ${updatedCount} advertisers`);
    
    // Show updated statistics
    const stats = db.prepare(`
        SELECT 
            COUNT(*) as total_advertisers,
            AVG(reputation_score) as avg_score,
            MAX(reputation_score) as max_score,
            MIN(reputation_score) as min_score
        FROM advertiser_reputation
    `).get();
    
    console.log('\nUpdated Reputation Statistics:');
    console.log(`  Total advertisers tracked: ${stats.total_advertisers}`);
    console.log(`  Average score: ${Math.round(stats.avg_score)}`);
    console.log(`  Highest score: ${stats.max_score}`);
    console.log(`  Lowest score: ${stats.min_score}`);
    
} catch (error) {
    console.error('Error updating reputation:', error);
} finally {
    db.close();
}