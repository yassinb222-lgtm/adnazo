/**
 * SEO helper (Phase 7.13)
 * Meta tags, canonical, Open Graph, Twitter, JSON-LD, sitemap, robots.
 */
const branding = require("../../config/branding");
const { db } = require("../../../db");

function siteUrl() {
    return String(process.env.APP_URL || branding.siteUrl || "https://adnazo.com").replace(/\/$/, "");
}

function siteName() {
    return branding.getSeoSiteName() || branding.appName || "Adnazo";
}

function defaultImage() {
    return `${siteUrl()}/icons/icon-512.png`;
}

function clip(text, max) {
    const raw = String(text || "").replace(/\s+/g, " ").trim();
    if (raw.length <= max) return raw;
    return raw.slice(0, max - 1).trim() + "…";
}

function escapeHtml(value) {
    return String(value || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function escapeXml(value) {
    return escapeHtml(value).replace(/'/g, "&apos;");
}

function slugify(value) {
    const s = String(value || "category").trim().toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
        .replace(/^-+|-+$/g, "");
    return s || "category";
}

function absoluteUrl(pathname) {
    if (!pathname) return siteUrl() + "/";
    if (String(pathname).startsWith("http")) return pathname;
    return siteUrl() + (String(pathname).startsWith("/") ? pathname : `/${pathname}`);
}

function generateSeoMeta(pageType, data = {}) {
    const type = String(pageType || "home").toLowerCase();
    let title = siteName();
    let description = branding.slogan || "Discover ads, advertisers, and categories.";
    let pathName = "/";
    let ogType = "website";
    let image = data.image || defaultImage();

    if (type === "home") {
        title = `${siteName()} — Discover ads and advertisers`;
        description = `${siteName()} is a marketplace to browse ads, categories, and advertisers.`;
        pathName = "/";
    } else if (type === "ad") {
        const name = data.title || data.name || "Ad";
        title = `${name} | ${siteName()}`;
        description = clip(data.description || `View this ad on ${siteName()}.`, 160);
        pathName = `/ads/${data.id}`;
        ogType = "product";
        if (data.image_url) image = absoluteUrl(data.image_url);
    } else if (type === "advertiser") {
        const name = data.company_name || data.name || "Advertiser";
        title = `${name} | ${siteName()}`;
        description = clip(data.description || `Browse ads from ${name} on ${siteName()}.`, 160);
        pathName = `/advertisers/${data.id}`;
        ogType = "profile";
    } else if (type === "category") {
        const name = data.name || data.category || "Category";
        title = `${name} ads | ${siteName()}`;
        description = clip(data.description || `Browse ${name} ads on ${siteName()}.`, 160);
        pathName = `/categories/${encodeURIComponent(data.slug || slugify(name))}`;
    }

    const canonical = data.canonical || absoluteUrl(pathName);
    return {
        page_type: type,
        title,
        description,
        canonical,
        image,
        open_graph: {
            "og:type": ogType,
            "og:title": title,
            "og:description": description,
            "og:url": canonical,
            "og:image": image,
            "og:site_name": siteName()
        },
        twitter: {
            "twitter:card": "summary_large_image",
            "twitter:title": title,
            "twitter:description": description,
            "twitter:image": image,
            "twitter:site": branding.twitterHandle || "@adnazo"
        }
    };
}

function renderMetaTags(meta) {
    const og = meta.open_graph || {};
    const tw = meta.twitter || {};
    const lines = [
        `<title>${escapeHtml(meta.title)}</title>`,
        `<meta name="description" content="${escapeHtml(meta.description)}">`,
        `<link rel="canonical" href="${escapeHtml(meta.canonical)}">`
    ];
    for (const [key, value] of Object.entries(og)) {
        lines.push(`<meta property="${escapeHtml(key)}" content="${escapeHtml(value)}">`);
    }
    for (const [key, value] of Object.entries(tw)) {
        lines.push(`<meta name="${escapeHtml(key)}" content="${escapeHtml(value)}">`);
    }
    return lines.join("\n");
}

function jsonLdOrganization() {
    return branding.getOrganizationSchema();
}

function jsonLdProduct(ad) {
    const meta = generateSeoMeta("ad", ad || {});
    return {
        "@context": "https://schema.org",
        "@type": "Product",
        name: ad && (ad.title || ad.name) || "Ad",
        description: meta.description,
        image: meta.image,
        url: meta.canonical,
        brand: {
            "@type": "Brand",
            name: (ad && ad.brand) || siteName()
        },
        offers: {
            "@type": "Offer",
            url: meta.canonical,
            availability: "https://schema.org/InStock",
            seller: {
                "@type": "Organization",
                name: siteName()
            }
        }
    };
}

function jsonLdBreadcrumb(items) {
    const list = Array.isArray(items) && items.length
        ? items
        : [{ name: "Home", path: "/" }];
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: list.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            item: absoluteUrl(item.path)
        }))
    };
}

function renderJsonLd(schemas) {
    const list = Array.isArray(schemas) ? schemas.filter(Boolean) : [schemas];
    return list.map((schema) =>
        `<script type="application/ld+json">${JSON.stringify(schema)}</script>`
    ).join("\n");
}

function listCategories() {
    let rows = [];
    try {
        rows = db.prepare(
            `SELECT id, COALESCE(NULLIF(name, ''), name_en, name_ar) AS name
             FROM categories
             WHERE COALESCE(NULLIF(name, ''), name_en, name_ar) IS NOT NULL
             ORDER BY name ASC
             LIMIT 200`
        ).all();
    } catch (_) { /* ignore */ }
    if (rows.length) {
        return rows.map((row) => ({
            id: row.id,
            name: row.name,
            slug: slugify(row.name)
        }));
    }
    try {
        return db.prepare(
            `SELECT DISTINCT category AS name FROM ads
             WHERE category IS NOT NULL AND TRIM(category) != ''
               AND status = 'active'
             ORDER BY category ASC
             LIMIT 200`
        ).all().map((row, index) => ({
            id: index + 1,
            name: row.name,
            slug: slugify(row.name)
        }));
    } catch (_) {
        return [];
    }
}

function listAdvertisers() {
    let rows = [];
    try {
        rows = db.prepare(
            `SELECT id, company_name AS name FROM advertisers
             WHERE company_name IS NOT NULL
             ORDER BY id DESC
             LIMIT 200`
        ).all();
    } catch (_) { /* ignore */ }
    if (rows.length) return rows;
    try {
        return db.prepare(
            `SELECT DISTINCT a.advertiser_id AS id, COALESCE(u.full_name, 'Advertiser') AS name
             FROM ads a
             LEFT JOIN users u ON u.id = a.advertiser_id
             WHERE a.status = 'active' AND a.advertiser_id IS NOT NULL
             ORDER BY a.advertiser_id DESC
             LIMIT 200`
        ).all();
    } catch (_) {
        return [];
    }
}

function listActiveAds() {
    try {
        return db.prepare(
            `SELECT id, title, description, category, image_url, advertiser_id, created_at, brand
             FROM ads
             WHERE status = 'active' AND (is_archived IS NULL OR is_archived = 0 OR is_archived = 'false')
             ORDER BY id DESC
             LIMIT 1000`
        ).all();
    } catch (_) {
        return [];
    }
}

function getAd(id) {
    try {
        return db.prepare(
            `SELECT id, title, description, category, image_url, advertiser_id, status, brand
             FROM ads
             WHERE id = ? AND status = 'active'
               AND (is_archived IS NULL OR is_archived = 0 OR is_archived = 'false')`
        ).get(id);
    } catch (_) {
        return null;
    }
}

function getAdvertiser(id) {
    try {
        const row = db.prepare(
            "SELECT id, company_name AS name, website FROM advertisers WHERE id = ?"
        ).get(id);
        if (row) return row;
    } catch (_) { /* ignore */ }
    try {
        const user = db.prepare("SELECT id, full_name AS name FROM users WHERE id = ?").get(id);
        if (user) return user;
    } catch (_) { /* ignore */ }
    return null;
}

function getCategoryBySlug(slug) {
    const decoded = decodeURIComponent(String(slug || ""));
    return listCategories().find((row) => row.slug === decoded || row.slug === slugify(decoded) || String(row.id) === decoded);
}

function buildSitemapXml() {
    const urls = [
        { loc: absoluteUrl("/"), changefreq: "daily", priority: "1.0" },
        { loc: absoluteUrl("/categories"), changefreq: "daily", priority: "0.8" },
        { loc: absoluteUrl("/advertisers"), changefreq: "daily", priority: "0.8" }
    ];
    for (const cat of listCategories()) {
        urls.push({ loc: absoluteUrl(`/categories/${encodeURIComponent(cat.slug)}`), changefreq: "daily", priority: "0.7" });
    }
    for (const adv of listAdvertisers()) {
        urls.push({ loc: absoluteUrl(`/advertisers/${adv.id}`), changefreq: "weekly", priority: "0.6" });
    }
    for (const ad of listActiveAds()) {
        urls.push({ loc: absoluteUrl(`/ads/${ad.id}`), changefreq: "daily", priority: "0.8" });
    }
    const body = urls.map((u) =>
        `  <url><loc>${escapeXml(u.loc)}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`
    ).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

function buildRobotsTxt() {
    return [
        "User-agent: *",
        "Allow: /",
        "Allow: /ads",
        "Allow: /categories",
        "Allow: /advertisers",
        "Disallow: /admin",
        "Disallow: /admin/",
        "Disallow: /api",
        "Disallow: /api/",
        "Disallow: /dashboard",
        "Disallow: /dashboard/",
        "Disallow: /operations",
        "Disallow: /operations/",
        "",
        `Sitemap: ${absoluteUrl("/sitemap.xml")}`,
        ""
    ].join("\n");
}

function seoStatus() {
    const sitemap = buildSitemapXml();
    const robots = buildRobotsTxt();
    const structured = jsonLdProduct({ id: 0, title: "Sample" });
    return {
        sitemap: sitemap.includes("<urlset") && sitemap.includes(absoluteUrl("/")),
        robots: robots.includes("Disallow: /admin") && robots.includes("Disallow: /api") && robots.includes("Allow: /ads"),
        structured_data: Boolean(structured && structured["@type"] === "Product")
    };
}

function renderPublicPage({ meta, schemas, bodyHtml }) {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="index, follow">
${renderMetaTags(meta)}
${renderJsonLd(schemas)}
<style>
  body { font-family: Inter, system-ui, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
  header { background: #0f766e; color: #fff; padding: 20px 24px; }
  header a { color: #fff; }
  main { max-width: 960px; margin: 0 auto; padding: 24px; }
  ul { padding-left: 20px; }
  li { margin: 8px 0; }
  a { color: #0f766e; }
  .note { color: #64748b; font-size: 13px; }
</style>
</head>
<body>
<header>
  <strong>${escapeHtml(siteName())}</strong>
  · <a href="/">Home</a>
  · <a href="/categories">Categories</a>
  · <a href="/advertisers">Advertisers</a>
</header>
<main>
${bodyHtml}
<p class="note">Read-only public page. No editing.</p>
</main>
</body>
</html>`;
}

module.exports = {
    siteUrl,
    siteName,
    slugify,
    generateSeoMeta,
    renderMetaTags,
    jsonLdOrganization,
    jsonLdProduct,
    jsonLdBreadcrumb,
    renderJsonLd,
    listCategories,
    listAdvertisers,
    listActiveAds,
    getAd,
    getAdvertiser,
    getCategoryBySlug,
    buildSitemapXml,
    buildRobotsTxt,
    seoStatus,
    renderPublicPage,
    absoluteUrl,
    escapeHtml
};
