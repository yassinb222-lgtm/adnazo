const express = require('express');
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(path.join(__dirname, 'adsmarket.db'));
const router = express.Router();

// Get company profile by ID
router.get('/api/company/:id', (req, res) => {
    const companyId = parseInt(req.params.id);
    
    try {
        const company = db.prepare(`
            SELECT id, company_name, description, website, country, city,
                   logo_url, verified, reputation_score, created_at
            FROM advertisers WHERE id = ?
        `).get(companyId);
        
        if (!company) {
            return res.status(404).json({ error: 'Company not found' });
        }
        
        const stats = db.prepare(`
            SELECT total_ads, active_ads, total_views, total_clicks,
                   total_favorites, reputation_score, last_calculated
            FROM advertiser_reputation WHERE advertiser_id = ?
        `).get(companyId);
        
        const products = db.prepare(`
            SELECT id, name, description, price, currency, country, status
            FROM products WHERE brand_id = ? LIMIT 20
        `).all(companyId);
        
        const ads = db.prepare(`
            SELECT id, title, description, status, views, clicks, favorites
            FROM ads WHERE advertiser_id = ? ORDER BY created_at DESC LIMIT 20
        `).all(companyId);
        
        res.json({
            id: company.id,
            company_name: company.company_name,
            description: company.description,
            website: company.website,
            country: company.country,
            city: company.city,
            logo_url: company.logo_url,
            verified: company.verified,
            reputation_score: company.reputation_score,
            created_at: company.created_at,
            stats: stats || {
                total_ads: 0, active_ads: 0, total_views: 0,
                total_clicks: 0, total_favorites: 0,
                reputation_score: 0, last_calculated: null
            },
            products: products || [],
            ads: ads || []
        });
    } catch (error) {
        console.error('Error fetching company profile:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get all companies for directory
router.get('/api/companies', (req, res) => {
    try {
        const companies = db.prepare(`
            SELECT id, company_name, description, website, country, city,
                   logo_url, verified, reputation_score
            FROM advertisers ORDER BY reputation_score DESC, created_at DESC LIMIT 50
        `).all();
        res.json(companies);
    } catch (error) {
        console.error('Error fetching companies:', error);
        res.status(500).json({ error: 'Internal server error' });
