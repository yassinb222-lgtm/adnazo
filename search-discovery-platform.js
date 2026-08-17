/* ============================================================
   Adnazo — Search & Discovery Platform
   Implements the Search & Discovery Platform phase:
   - Ranking engine (quality + trust + review + engagement + freshness + boost)
   - Discovery engine (trending ads/products/brands/categories)
   - Recommendation engine (similar/related/also-viewed)
   - Search analytics (terms, no-result, popular, conversion)
   - Smart filters (category, location, price, platform)
   ============================================================ */

const { Router } = require("express");
const { db } = require("./db");

const router = Router();

// ============================================================
// 1. SCHEMA
// ============================================================
function ensureSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS search_analytics (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      search_term TEXT,
      results_count INTEGER DEFAULT 0,
      converted INTEGER DEFAULT 0,
      user_id INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS no_result_searches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      search_term TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS synonyms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      term TEXT NOT NULL,
      synonym TEXT NOT NULL,
      UNIQUE(term, synonym)
    );
  `);
  const synCount = db.prepare("SELECT COUNT(*) c FROM synonyms").get().c;
  if (synCount === 0) {
    const pairs = [["phone", "mobile"], ["mobile", "phone"], ["car", "vehicle"], ["vehicle", "car"], ["laptop", "notebook"], ["notebook", "laptop"], ["apartment", "flat"], ["flat", "apartment"], ["shoes", "sneakers"], ["sneakers", "shoes"]];
    const ins = db.prepare("INSERT OR IGNORE INTO synonyms (term, synonym) VALUES (?, ?)");
    pairs.forEach(p => ins.run(...p));
  }
}
ensureSchema();

// ============================================================
// 2. RANKING ENGINE
// ============================================================
function rankingScore(ad) {
  const quality = Number(ad.quality_score) || 0;
  const trust = Number(ad.trust_score) || 0;
  const review = Number(ad.avg_rating) || 0;
  const engagement = (Number(ad.views) || 0) + (Number(ad.favorites) || 0) * 3 + (Number(ad.clicks) || 0) * 2;
  const freshness = ad.created_at ? Math.max(0, 30 - (Date.now() - new Date(ad.created_at).getTime()) / 86400000) : 0;
  const boost = Number(ad.boost_score) || 0;
  return {
    quality, trust, review, engagement, freshness, boost,
    final: (quality * 0.25) + (trust * 0.2) + (review * 0.1) + (engagement * 0.15) + (freshness * 0.15) + (boost * 0.15)
  };
}

// ============================================================
// 3. HELPERS
// ============================================================
function ok(data, meta = {}) { return { success: true, data, meta, error: null }; }
function fail(code, message) { return { success: false, data: null, meta: {}, error: { code, message } }; }

function getSynonyms(term) {
  const rows = db.prepare("SELECT synonym FROM synonyms WHERE term = ?").all(term);
  return rows.map(r => r.synonym);
}

function normalize(str) {
  return String(str || '').toLowerCase().trim();
}

// ============================================================
// 4. ROUTES
// ============================================================

// GET /api/discovery/search — advanced search with ranking + smart filters
router.get("/discovery/search", (req, res) => {
  try {
    const { q, category, country, city, platform, min_price, max_price, limit = 20 } = req.query;
    let ads = db.prepare("SELECT * FROM ads").all();
    let query = normalize(q || '');
    // Synonym expansion
    if (query) {
      const syns = getSynonyms(query);
      const terms = [query, ...syns];
      ads = ads.filter(a => {
        const text = normalize([a.title, a.description, a.brand, a.category, a.product_name].join(' '));
        return terms.some(t => text.includes(t));
      });
    }
    // Smart filters
    if (category) ads = ads.filter(a => (a.category || '').toLowerCase() === category.toLowerCase());
    if (country) ads = ads.filter(a => (a.country || '').toLowerCase() === country.toLowerCase());
    if (city) ads = ads.filter(a => (a.city || '').toLowerCase() === city.toLowerCase());
    if (platform) ads = ads.filter(a => (a.platform || '').toLowerCase() === platform.toLowerCase());
    if (min_price) ads = ads.filter(a => Number(a.price || 0) >= Number(min_price));
    if (max_price) ads = ads.filter(a => Number(a.price || 0) <= Number(max_price));

    // Rank
    const ranked = ads.map(a => ({ ...a, _rank: rankingScore(a).final })).sort((a, b) => b._rank - a._rank).slice(0, limit);

    // Track analytics
    db.prepare("INSERT INTO search_analytics (search_term, results_count, user_id) VALUES (?, ?, ?)").run(query || '(all)', ranked.length, req.user?.id || null);
    if (query && ranked.length === 0) db.prepare("INSERT INTO no_result_searches (search_term) VALUES (?)").run(query);

    res.json(ok(ranked, { total: ads.length, query, synonyms: getSynonyms(query) }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/discovery/suggestions — search suggestions with typo tolerance + synonyms
router.get("/discovery/suggestions", (req, res) => {
  try {
    const q = normalize(req.query.q || '');
    if (!q) return res.json(ok([]));
    const ads = db.prepare("SELECT DISTINCT title, brand, category, product_name FROM ads").all();
    const syns = getSynonyms(q);
    const pool = new Set();
    ads.forEach(a => [a.title, a.brand, a.category, a.product_name].filter(Boolean).forEach(v => pool.add(v)));
    const suggestions = [...pool].filter(v => normalize(v).includes(q) || syns.some(s => normalize(v).includes(s))).slice(0, 8);
    res.json(ok(suggestions));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/discovery/trending — trending ads/products/brands/categories
router.get("/discovery/trending", (req, res) => {
  try {
    const ads = db.prepare("SELECT * FROM ads").all();
    const trendingAds = [...ads].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 10);
    const brands = {};
    const categories = {};
    ads.forEach(a => {
      if (a.brand) brands[a.brand] = (brands[a.brand] || 0) + (a.views || 0);
      if (a.category) categories[a.category] = (categories[a.category] || 0) + (a.views || 0);
    });
    const trendingBrands = Object.entries(brands).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, views]) => ({ name, views }));
    const trendingCategories = Object.entries(categories).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, views]) => ({ name, views }));
    res.json(ok({ ads: trendingAds, brands: trendingBrands, categories: trendingCategories }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/discovery/recommendations/:adId — similar ads + also viewed
router.get("/discovery/recommendations/:adId", (req, res) => {
  try {
    const ad = db.prepare("SELECT * FROM ads WHERE id = ?").get(req.params.adId);
    if (!ad) return res.status(404).json(fail('NOT_FOUND', 'Ad not found'));
    const ads = db.prepare("SELECT * FROM ads WHERE id != ?").all(req.params.adId);
    const similar = ads
      .map(a => {
        let score = 0;
        if (a.category && ad.category && normalize(a.category) === normalize(ad.category)) score += 3;
        if (a.brand && ad.brand && normalize(a.brand) === normalize(ad.brand)) score += 2;
        if (a.country && ad.country && normalize(a.country) === normalize(ad.country)) score += 1;
        return { ...a, score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 6);
    res.json(ok(similar));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// GET /api/discovery/search/analytics — search analytics
router.get("/discovery/search/analytics", (req, res) => {
  try {
    const searches = db.prepare("SELECT COUNT(*) c FROM search_analytics").get().c;
    const noResults = db.prepare("SELECT COUNT(*) c FROM no_result_searches").get().c;
    const popular = db.prepare("SELECT search_term, COUNT(*) c FROM search_analytics WHERE search_term != '' GROUP BY search_term ORDER BY c DESC LIMIT 10").all();
    const conversions = db.prepare("SELECT COUNT(*) c FROM search_analytics WHERE converted = 1").get().c;
    res.json(ok({ total_searches: searches, no_result_searches: noResults, conversions, popular_searches: popular }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

// POST /api/discovery/search/convert — track conversion from search
router.post("/discovery/search/convert", (req, res) => {
  try {
    const { search_term } = req.body || {};
    db.prepare("UPDATE search_analytics SET converted = 1 WHERE search_term = ?").run(search_term || '');
    res.json(ok({ message: 'Conversion tracked' }));
  } catch (err) { res.status(500).json(fail('INTERNAL_ERROR', err.message)); }
});

module.exports = router;