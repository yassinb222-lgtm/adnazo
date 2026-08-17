const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));
const router = express.Router();

// Helper function to build search query
function buildSearchQuery(table, searchTerm, filters = {}) {
    let query = `SELECT * FROM ${table} WHERE 1=1`;
    const params = [];
    
    // Full-text search
    if (searchTerm) {
        if (table === 'ads') {
            query += ` AND (title LIKE ? OR description LIKE ? OR category LIKE ?)`;
            const term = `%${searchTerm}%`;
            params.push(term, term, term);
        } else if (table === 'products') {
            query += ` AND (name LIKE ? OR description LIKE ? OR category LIKE ?)`;
            const term = `%${searchTerm}%`;
            params.push(term, term, term);
        } else if (table === 'brands') {
            query += ` AND name LIKE ?`;
            params.push(`%${searchTerm}%`);
        } else if (table === 'advertisers') {
            query += ` AND (company_name LIKE ? OR description LIKE ?)`;
            const term = `%${searchTerm}%`;
            params.push(term, term);
        }
    }
    
    // Apply filters
    if (filters.country) {
        query += ` AND country = ?`;
        params.push(filters.country);
    }
    if (filters.city) {
        query += ` AND city = ?`;
        params.push(filters.city);
    }
    if (filters.category) {
        query += ` AND category = ?`;
        params.push(filters.category);
    }
    if (filters.platform && table === 'ads') {
        query += ` AND platform = ?`;
        params.push(filters.platform);
    }
    if (filters.brand_id && table === 'products') {
        query += ` AND brand_id = ?`;
        params.push(filters.brand_id);
    }
    if (filters.advertiser_id && table === 'ads') {
        query += ` AND advertiser_id = ?`;
        params.push(filters.advertiser_id);
    }
    if (filters.gender_target && table === 'ads') {
        query += ` AND gender_target = ?`;
        params.push(filters.gender_target);
    }
    if (filters.status) {
        query += ` AND status = ?`;
        params.push(filters.status);
    }
    
    return { query, params };
}

// GET /api/search - Global search across all entities
router.get('/api/search', (req, res) => {
    const { q, type, ...filters } = req.query;
    const searchTerm = q || '';
    const searchType = type || 'all'; // all, ads, products, brands, companies
    
    try {
        let results = {
            ads: [],
            products: [],
            brands: [],
            companies: []
        };
        
        // Search ads
        if (searchType === 'all' || searchType === 'ads') {
            const { query, params } = buildSearchQuery('ads', searchTerm, filters);
            const adsQuery = query + ` ORDER BY created_at DESC LIMIT 50`;
            results.ads = db.prepare(adsQuery).all(...params);
        }
        
        // Search products
        if (searchType === 'all' || searchType === 'products') {
            const { query, params } = buildSearchQuery('products', searchTerm, filters);
            const productsQuery = query + ` ORDER BY created_at DESC LIMIT 50`;
            results.products = db.prepare(productsQuery).all(...params);
        }
        
        // Search brands
        if (searchType === 'all' || searchType === 'brands') {
            const { query, params } = buildSearchQuery('brands', searchTerm, filters);
            const brandsQuery = query + ` ORDER BY name ASC LIMIT 50`;
            results.brands = db.prepare(brandsQuery).all(...params);
        }
        
        // Search companies (advertisers)
        if (searchType === 'all' || searchType === 'companies') {
            const { query, params } = buildSearchQuery('advertisers', searchTerm, filters);
            const companiesQuery = query + ` ORDER BY company_name ASC LIMIT 50`;
            results.companies = db.prepare(companiesQuery).all(...params);
        }
        
        res.json({
            query: searchTerm,
            filters,
            results,
            total: results.ads.length + results.products.length + results.brands.length + results.companies.length
        });
        
    } catch (error) {
        console.error('Search error:', error);
        res.status(500).json({ error: 'Search failed' });
    }
});

// GET /api/search/suggestions - Autocomplete suggestions
router.get('/api/search/suggestions', (req, res) => {
    const { q, limit = 10 } = req.query;
    const searchTerm = q || '';
    
    try {
        const suggestions = [];
        
        if (searchTerm.length >= 2) {
            // Get ad title suggestions
            const adSuggestions = db.prepare(`
                SELECT DISTINCT title as text, 'ad' as type
                FROM ads
                WHERE title LIKE ?
                LIMIT ?
            `).all(`%${searchTerm}%`, parseInt(limit));
            suggestions.push(...adSuggestions);
            
            // Get product name suggestions
            const productSuggestions = db.prepare(`
                SELECT DISTINCT name as text, 'product' as type
                FROM products
                WHERE name LIKE ?
                LIMIT ?
            `).all(`%${searchTerm}%`, parseInt(limit));
            suggestions.push(...productSuggestions);
            
            // Get brand suggestions
            const brandSuggestions = db.prepare(`
                SELECT DISTINCT name as text, 'brand' as type
                FROM brands
                WHERE name LIKE ?
                LIMIT ?
            `).all(`%${searchTerm}%`, parseInt(limit));
            suggestions.push(...brandSuggestions);
            
            // Get company suggestions
            const companySuggestions = db.prepare(`
                SELECT DISTINCT company_name as text, 'company' as type
                FROM advertisers
                WHERE company_name LIKE ?
                LIMIT ?
            `).all(`%${searchTerm}%`, parseInt(limit));
            suggestions.push(...companySuggestions);
        }
        
        res.json(suggestions.slice(0, parseInt(limit)));
        
    } catch (error) {
        console.error('Suggestions error:', error);
        res.status(500).json({ error: 'Failed to get suggestions' });
    }
});

// GET /api/search/trending - Trending searches
router.get('/api/search/trending', (req, res) => {
    try {
        // Get most viewed ads as trending
        const trendingAds = db.prepare(`
            SELECT title, views, 'ad' as type
            FROM ads
            WHERE status = 'active'
            ORDER BY views DESC
            LIMIT 10
        `).all();
        
        // Get most viewed products
        const trendingProducts = db.prepare(`
            SELECT name, views, 'product' as type
            FROM products
            WHERE status = 'active'
            ORDER BY views DESC
            LIMIT 10
        `).all();
        
        const trending = [...trendingAds, ...trendingProducts]
            .sort((a, b) => b.views - a.views)
            .slice(0, 15);
        
        res.json(trending);
        
    } catch (error) {
        console.error('Trending error:', error);
        res.status(500).json({ error: 'Failed to get trending searches' });
    }
});

// GET /api/search/brands - Popular brands
router.get('/api/search/brands', (req, res) => {
    try {
        const brands = db.prepare(`
            SELECT b.*, COUNT(p.id) as product_count, SUM(p.views) as total_views
            FROM brands b
            LEFT JOIN products p ON p.brand_id = b.id
            GROUP BY b.id
            ORDER BY total_views DESC, product_count DESC
            LIMIT 50
        `).all();
        
        res.json(brands);
        
    } catch (error) {
        console.error('Brands error:', error);
        res.status(500).json({ error: 'Failed to get brands' });
    }
});

// GET /api/search/companies - Popular companies
router.get('/api/search/companies', (req, res) => {
    try {
        const companies = db.prepare(`
            SELECT a.*, 
                   COUNT(ad.id) as ad_count,
                   SUM(ad.views) as total_views,
                   COALESCE(ar.reputation_score, 0) as reputation_score
            FROM advertisers a
            LEFT JOIN ads ad ON ad.advertiser_id = a.id
            LEFT JOIN advertiser_reputation ar ON ar.advertiser_id = a.id
            GROUP BY a.id
            ORDER BY reputation_score DESC, total_views DESC
            LIMIT 50
        `).all();
        
        res.json(companies);
        
    } catch (error) {
        console.error('Companies error:', error);
        res.status(500).json({ error: 'Failed to get companies' });
    }
});

module.exports = router;