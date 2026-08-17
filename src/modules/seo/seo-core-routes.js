/**
 * SEO & public visibility routes (Phase 7.13)
 */
const { Router } = require("express");
const seo = require("./seo-core");

const router = Router();

router.get("/sitemap.xml", (req, res) => {
    res.set("Content-Type", "application/xml; charset=utf-8");
    res.send(seo.buildSitemapXml());
});

router.get("/robots.txt", (req, res) => {
    res.set("Content-Type", "text/plain; charset=utf-8");
    res.send(seo.buildRobotsTxt());
});

router.get("/seo/status", (req, res) => {
    res.json(seo.seoStatus());
});

router.get("/categories", (req, res) => {
    const meta = seo.generateSeoMeta("home", {});
    meta.title = `Categories | ${seo.siteName()}`;
    meta.description = `Browse all ad categories on ${seo.siteName()}.`;
    meta.canonical = seo.absoluteUrl("/categories");
    meta.open_graph["og:title"] = meta.title;
    meta.open_graph["og:url"] = meta.canonical;
    meta.twitter["twitter:title"] = meta.title;
    const cats = seo.listCategories();
    const body = `<h1>Categories</h1><ul>${cats.map((c) =>
        `<li><a href="/categories/${encodeURIComponent(c.slug)}">${seo.escapeHtml(c.name)}</a></li>`
    ).join("") || "<li>No categories yet.</li>"}</ul>`;
    res.set("Content-Type", "text/html; charset=utf-8");
    res.send(seo.renderPublicPage({
        meta,
        schemas: [
            seo.jsonLdOrganization(),
            seo.jsonLdBreadcrumb([
                { name: "Home", path: "/" },
                { name: "Categories", path: "/categories" }
            ])
        ],
        bodyHtml: body
    }));
});

router.get("/categories/:slug", (req, res) => {
    const cat = seo.getCategoryBySlug(req.params.slug);
    if (!cat) return res.status(404).send("Category not found");
    const meta = seo.generateSeoMeta("category", cat);
    const ads = seo.listActiveAds().filter((ad) => seo.slugify(ad.category || "") === cat.slug);
    const body = `<h1>${seo.escapeHtml(cat.name)}</h1>
      <ul>${ads.map((ad) =>
        `<li><a href="/ads/${ad.id}">${seo.escapeHtml(ad.title || "Ad")}</a></li>`
      ).join("") || "<li>No active ads in this category.</li>"}</ul>`;
    res.set("Content-Type", "text/html; charset=utf-8");
    res.send(seo.renderPublicPage({
        meta,
        schemas: [
            seo.jsonLdOrganization(),
            seo.jsonLdBreadcrumb([
                { name: "Home", path: "/" },
                { name: "Categories", path: "/categories" },
                { name: cat.name, path: `/categories/${encodeURIComponent(cat.slug)}` }
            ])
        ],
        bodyHtml: body
    }));
});

router.get("/advertisers", (req, res) => {
    const meta = seo.generateSeoMeta("home", {});
    meta.title = `Advertisers | ${seo.siteName()}`;
    meta.description = `Browse advertiser profiles on ${seo.siteName()}.`;
    meta.canonical = seo.absoluteUrl("/advertisers");
    meta.open_graph["og:title"] = meta.title;
    meta.open_graph["og:url"] = meta.canonical;
    meta.twitter["twitter:title"] = meta.title;
    const rows = seo.listAdvertisers();
    const body = `<h1>Advertisers</h1><ul>${rows.map((row) =>
        `<li><a href="/advertisers/${row.id}">${seo.escapeHtml(row.name || "Advertiser")}</a></li>`
    ).join("") || "<li>No advertisers yet.</li>"}</ul>`;
    res.set("Content-Type", "text/html; charset=utf-8");
    res.send(seo.renderPublicPage({
        meta,
        schemas: [
            seo.jsonLdOrganization(),
            seo.jsonLdBreadcrumb([
                { name: "Home", path: "/" },
                { name: "Advertisers", path: "/advertisers" }
            ])
        ],
        bodyHtml: body
    }));
});

router.get("/advertisers/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    const adv = seo.getAdvertiser(id);
    if (!adv) return res.status(404).send("Advertiser not found");
    const meta = seo.generateSeoMeta("advertiser", { id: adv.id, company_name: adv.name });
    const ads = seo.listActiveAds().filter((ad) => Number(ad.advertiser_id) === Number(adv.id));
    const body = `<h1>${seo.escapeHtml(adv.name || "Advertiser")}</h1>
      <ul>${ads.map((ad) =>
        `<li><a href="/ads/${ad.id}">${seo.escapeHtml(ad.title || "Ad")}</a></li>`
      ).join("") || "<li>No active ads.</li>"}</ul>`;
    res.set("Content-Type", "text/html; charset=utf-8");
    res.send(seo.renderPublicPage({
        meta,
        schemas: [
            seo.jsonLdOrganization(),
            seo.jsonLdBreadcrumb([
                { name: "Home", path: "/" },
                { name: "Advertisers", path: "/advertisers" },
                { name: adv.name || "Advertiser", path: `/advertisers/${adv.id}` }
            ])
        ],
        bodyHtml: body
    }));
});

router.get("/ads/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    const ad = seo.getAd(id);
    if (!ad) return res.status(404).send("Ad not found");
    const meta = seo.generateSeoMeta("ad", ad);
    const crumbs = [
        { name: "Home", path: "/" },
        { name: "Categories", path: "/categories" }
    ];
    if (ad.category) {
        crumbs.push({ name: ad.category, path: `/categories/${encodeURIComponent(seo.slugify(ad.category))}` });
    }
    crumbs.push({ name: ad.title || "Ad", path: `/ads/${ad.id}` });
    const body = `<h1>${seo.escapeHtml(ad.title || "Ad")}</h1>
      <p>${seo.escapeHtml(ad.description || "")}</p>
      ${ad.advertiser_id ? `<p>Advertiser: <a href="/advertisers/${ad.advertiser_id}">Profile</a></p>` : ""}`;
    res.set("Content-Type", "text/html; charset=utf-8");
    res.send(seo.renderPublicPage({
        meta,
        schemas: [
            seo.jsonLdOrganization(),
            seo.jsonLdProduct(ad),
            seo.jsonLdBreadcrumb(crumbs)
        ],
        bodyHtml: body
    }));
});

module.exports = router;
