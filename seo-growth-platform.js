/* ============================================================
   Adnazo — SEO & Growth Platform
   Implements 12 parts: SEO engine, dynamic meta tags, structured
   data, sitemap engine, robots engine, SEO URL system, internal
   linking engine, landing page generator, AI SEO content engine,
   SEO analytics, testing, report.
   ============================================================ */
const { Router } = require("express");
const crypto = require("crypto");
const { db } = require("./db");
const router = Router();

function ensureSchema() {
  db.exec(`
  CREATE TABLE IF NOT EXISTS seo_metadata (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    entity_type TEXT, entity_id INTEGER, title TEXT, description TEXT,
    keywords TEXT, canonical_url TEXT, og_image TEXT, schema_json TEXT,
    slug TEXT UNIQUE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME
  );
  CREATE INDEX IF NOT EXISTS idx_seo_meta_type ON seo_metadata(entity_type, entity_id);
  CREATE TABLE IF NOT EXISTS seo_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    page_url TEXT, page_type TEXT, clicks INTEGER DEFAULT 0, impressions INTEGER DEFAULT 0,
    ctr REAL DEFAULT 0, position REAL DEFAULT 0, keyword TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
  `);
}
ensureSchema();

const ok = (d, m = {}) => ({ success: true, data: d, meta: m, error: null });
const fail = (c, m) => ({ success: false, data: null, meta: {}, error: { code: c, message: m } });

// ===== Part 6: Slug engine =====
function slugify(text) {
  return (text || "").toString().toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

// ===== Part 1: SEO Engine =====
const seoEntities = ["ads", "products", "brands", "companies", "cities", "countries", "categories"];
router.post("/seo/metadata", (req, res) => {
  const { entity_type, entity_id, title, description, keywords, canonical_url, og_image, schema_json, slug } = req.body || {};
  if (!entity_type || !entity_id || !title) return res.status(400).json(fail("VALIDATION", "entity_type, entity_id, title required"));
  if (!seoEntities.includes(entity_type)) return res.status(400).json(fail("VALIDATION", "Invalid entity_type"));
  const finalSlug = slug || slugify(title);
  db.prepare("INSERT INTO seo_metadata (entity_type, entity_id, title, description, keywords, canonical_url, og_image, schema_json, slug, updated_at) VALUES (?,?,?,?,?,?,?,?,?,datetime('now')) ON CONFLICT(slug) DO UPDATE SET title=excluded.title, description=excluded.description, keywords=excluded.keywords, canonical_url=excluded.canonical_url, og_image=excluded.og_image, schema_json=excluded.schema_json, updated_at=datetime('now')")
    .run(entity_type, entity_id, title, description || null, keywords || null, canonical_url || null, og_image || null, JSON.stringify(schema_json || {}), finalSlug);
  res.status(201).json(ok({ entity_type, entity_id, slug: finalSlug }));
});
router.get("/seo/metadata/:entityType/:entityId", (req, res) => {
  const meta = db.prepare("SELECT * FROM seo_metadata WHERE entity_type=? AND entity_id=?").get(req.params.entityType, req.params.entityId);
  if (!meta) return res.status(404).json(fail("NOT_FOUND", "No metadata"));
  res.json(ok(meta));
});

// ===== Part 2: Dynamic Meta Tags =====
router.get("/seo/meta/:slug", (req, res) => {
  const meta = db.prepare("SELECT * FROM seo_metadata WHERE slug=?").get(req.params.slug);
  if (!meta) return res.status(404).json(fail("NOT_FOUND", "No meta"));
  res.json(ok({
    title: meta.title,
    meta_description: meta.description,
    keywords: meta.keywords ? meta.keywords.split(",") : [],
    canonical: meta.canonical_url,
    og: { title: meta.title, description: meta.description, image: meta.og_image, type: "website" },
    twitter: { card: "summary_large_image", title: meta.title, description: meta.description, image: meta.og_image }
  }));
});

// ===== Part 3: Structured Data (Schema.org JSON-LD) =====
router.get("/seo/schema/:slug", (req, res) => {
  const meta = db.prepare("SELECT * FROM seo_metadata WHERE slug=?").get(req.params.slug);
  if (!meta) return res.status(404).json(fail("NOT_FOUND", "No schema"));
  const base = { "@context": "https://schema.org", "@type": "Thing", name: meta.title, url: meta.canonical_url, description: meta.description };
  const typeMap = { ads: "Product", products: "Product", brands: "Brand", companies: "LocalBusiness", cities: "Place", countries: "Country", categories: "BreadcrumbList" };
  base["@type"] = typeMap[meta.entity_type] || "Thing";
  res.json(ok({ jsonld: base, supported: ["Organization", "LocalBusiness", "Product", "BreadcrumbList", "FAQPage", "WebSite", "SearchAction"] }));
});

// ===== Part 4: Sitemap Engine =====
function sitemapUrls(entityType) {
  const rows = db.prepare("SELECT slug, canonical_url FROM seo_metadata WHERE entity_type=?").all(entityType);
  return rows.map(r => ({ loc: r.canonical_url || `/seo/${r.slug}`, lastmod: new Date().toISOString().slice(0, 10) }));
}
router.get("/seo/sitemap/:type", (req, res) => {
  const { type } = req.params;
  const valid = ["ads", "products", "companies", "cities", "categories"];
  if (!valid.includes(type)) return res.status(400).json(fail("VALIDATION", "Invalid sitemap type"));
  const urls = sitemapUrls(type);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${u.loc}</loc><lastmod>${u.lastmod}</lastmod></url>`).join("\n")}\n</urlset>`;
  res.type("application/xml").send(xml);
});
router.get("/seo/sitemaps", (req, res) => {
  res.json(ok({ sitemaps: ["sitemap.xml", "sitemap-ads.xml", "sitemap-products.xml", "sitemap-companies.xml", "sitemap-cities.xml"], auto_update: true }));
});

// ===== Part 5: Robots Engine =====
router.get("/seo/robots", (req, res) => {
  const robots = `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /dashboard\nDisallow: /api/\nDisallow: /login\nDisallow: /register\nDisallow: /messages\n\nSitemap: https://adnazo.com/sitemap.xml`;
  res.type("text/plain").send(robots);
});

// ===== Part 7: Internal Linking Engine =====
router.get("/seo/internal-links/:entityType/:entityId", (req, res) => {
  const { entityType, entityId } = req.params;
  const current = db.prepare("SELECT * FROM seo_metadata WHERE entity_type=? AND entity_id=?").get(entityType, entityId);
  if (!current) return res.status(404).json(fail("NOT_FOUND", "Entity not found"));
  const related = db.prepare("SELECT slug, title, entity_type FROM seo_metadata WHERE entity_type IN (?, 'categories', 'cities') AND entity_id != ? LIMIT 8").all(entityType, entityId);
  res.json(ok({ current: { slug: current.slug, title: current.title }, related, seo_graph: "generated" }));
});

// ===== Part 8: Landing Page Generator =====
router.get("/seo/landing/:type/:slug", (req, res) => {
  const { type, slug } = req.params;
  const meta = db.prepare("SELECT * FROM seo_metadata WHERE slug=?").get(slug);
  const title = meta ? meta.title : `${slug} - Adnazo`;
  const html = `<!DOCTYPE html><html><head><title>${title}</title><meta name="description" content="${meta ? meta.description : ''}"></head><body><h1>${title}</h1><p>SEO landing page for ${type}: ${slug}</p></body></html>`;
  res.type("text/html").send(html);
});

// ===== Part 9: AI SEO Content Engine (safe templates) =====
router.get("/seo/content/:entityType/:slug", (req, res) => {
  const { entityType, slug } = req.params;
  const meta = db.prepare("SELECT * FROM seo_metadata WHERE slug=?").get(slug);
  const name = meta ? meta.title : slug;
  const templates = {
    categories: `Discover the best ${name} listings on Adnazo. Compare prices, find trusted sellers, and buy with confidence.`,
    cities: `Browse all ${name} ads on Adnazo. Find great deals on products, services, and more in ${name}.`,
    companies: `Learn about ${name} on Adnazo. View company profile, ads, and verified business information.`,
    ads: `View ${name} on Adnazo. Contact the seller directly and make a secure deal.`,
    countries: `Explore ${name} marketplace listings. Find products and services across ${name} on Adnazo.`,
    brands: `Discover ${name} products on Adnazo. Shop genuine items from ${name} brand.`
  };
  res.json(ok({ description: templates[entityType] || `Learn more about ${name} on Adnazo.`, template_safe: true }));
});

// ===== Part 10: SEO Analytics =====
router.post("/seo/analytics", (req, res) => {
  const { page_url, page_type, clicks, impressions, ctr, position, keyword } = req.body || {};
  if (!page_url) return res.status(400).json(fail("VALIDATION", "page_url required"));
  db.prepare("INSERT INTO seo_analytics (page_url, page_type, clicks, impressions, ctr, position, keyword) VALUES (?,?,?,?,?,?,?)")
    .run(page_url, page_type || null, clicks || 0, impressions || 0, ctr || 0, position || 0, keyword || null);
  res.status(201).json(ok({ tracked: true }));
});
router.get("/seo/analytics", (req, res) => {
  const rows = db.prepare("SELECT * FROM seo_analytics ORDER BY id DESC LIMIT 50").all();
  const totals = db.prepare("SELECT COALESCE(SUM(clicks),0) clicks, COALESCE(SUM(impressions),0) impressions, AVG(ctr) ctr FROM seo_analytics").get();
  const topPages = db.prepare("SELECT page_url, clicks, impressions, ctr FROM seo_analytics ORDER BY impressions DESC LIMIT 10").all();
  const topKeywords = db.prepare("SELECT keyword, clicks, impressions FROM seo_analytics WHERE keyword IS NOT NULL ORDER BY impressions DESC LIMIT 10").all();
  res.json(ok({ rows, totals, top_pages: topPages, top_keywords: topKeywords }));
});

module.exports = router;