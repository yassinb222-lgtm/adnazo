/**
 * Phase 7.13 — SEO & public visibility tests
 * Run: node test/phase7-13-seo-tests.js
 */

const assert = require('assert');
const express = require('express');
const http = require('http');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-development-secret-please-change';
process.env.APP_URL = process.env.APP_URL || 'https://adnazo.com';

const { db } = require('../db');
const seo = require('../src/modules/seo/seo-core');
const seoCoreRoutes = require('../src/modules/seo/seo-core-routes');

let passed = 0;
let failed = 0;
const RUN_ID = `${Date.now()}_${process.pid}`;
let userSeq = 0;
const createdUsers = [];
const createdAds = [];
const createdAdvertisers = [];
const createdCategories = [];

function nextUserId() {
    userSeq += 1;
    return 883000000 + (process.pid % 1000) * 10000 + userSeq;
}

function test(name, fn) {
    return Promise.resolve()
        .then(() => fn())
        .then(() => {
            passed += 1;
            console.log(`  ✓ ${name}`);
        })
        .catch((err) => {
            failed += 1;
            console.log(`  ✗ ${name}: ${err.message}`);
        });
}

function createUser(userId) {
    db.prepare(
        `INSERT INTO users (id, full_name, email, password, role)
         VALUES (?, ?, ?, 'test-hash', 'user')`
    ).run(userId, `P713 ${RUN_ID}`, `p713_${RUN_ID}_${userId}@test.local`);
    createdUsers.push(userId);
}

function insertAd(advertiserId, title, category) {
    const info = db.prepare(
        `INSERT INTO ads (advertiser_id, title, description, category, status, is_archived)
         VALUES (?, ?, ?, ?, 'active', 0)`
    ).run(advertiserId, title, `Desc ${title}`, category);
    createdAds.push(info.lastInsertRowid);
    return info.lastInsertRowid;
}

function insertAdvertiser(id, name) {
    db.prepare(
        `INSERT INTO advertisers (id, company_name, email) VALUES (?, ?, ?)`
    ).run(id, name, `p713_${RUN_ID}_${id}@adv.local`);
    createdAdvertisers.push(id);
    return id;
}

function insertCategory(name) {
    try {
        const info = db.prepare(
            `INSERT INTO categories (name, name_en, name_ar) VALUES (?, ?, ?)`
        ).run(name, name, name);
        createdCategories.push(info.lastInsertRowid);
        return info.lastInsertRowid;
    } catch (_) {
        try {
            const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
            createdCategories.push(info.lastInsertRowid);
            return info.lastInsertRowid;
        } catch (__) {
            return null;
        }
    }
}

function buildApp() {
    const app = express();
    app.use(seoCoreRoutes);
    return app;
}

function requestApp(app, method, reqPath) {
    return new Promise((resolve, reject) => {
        const server = app.listen(0, '127.0.0.1', () => {
            const { port } = server.address();
            const req = http.request({
                hostname: '127.0.0.1',
                port,
                path: reqPath,
                method
            }, (res) => {
                let data = '';
                res.on('data', (chunk) => { data += chunk; });
                res.on('end', () => {
                    server.close();
                    let json = null;
                    try { json = JSON.parse(data); } catch (_) { /* plain */ }
                    resolve({ status: res.statusCode, body: data, json, type: res.headers['content-type'] || '' });
                });
            });
            req.on('error', (e) => { server.close(); reject(e); });
            req.end();
        });
    });
}

function cleanup() {
    for (const id of createdAds) {
        try { db.prepare('DELETE FROM ads WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdAdvertisers) {
        try { db.prepare('DELETE FROM advertisers WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const id of createdCategories) {
        try { db.prepare('DELETE FROM categories WHERE id = ?').run(id); } catch (_) { /* ignore */ }
    }
    for (const userId of createdUsers) {
        try { db.prepare('DELETE FROM users WHERE id = ?').run(userId); } catch (_) { /* ignore */ }
    }
}

async function runSuite() {
    console.log('=== Phase 7.13 — SEO & Public Visibility Tests ===\n');
    const app = buildApp();
    const sellerId = nextUserId();
    const advId = nextUserId();
    createUser(sellerId);
    insertAdvertiser(advId, `P713 Co ${RUN_ID}`);
    const catName = `Electronics ${RUN_ID}`;
    insertCategory(catName);
    const adId = insertAd(sellerId, `P713 Phone ${RUN_ID}`, catName);

    await test('seo helper generates home meta tags', () => {
        const meta = seo.generateSeoMeta('home');
        assert.ok(meta.title);
        assert.ok(meta.description);
        assert.ok(meta.canonical);
        assert.ok(meta.open_graph['og:title']);
        assert.ok(meta.open_graph['og:url']);
        assert.ok(meta.twitter['twitter:card']);
        assert.ok(meta.twitter['twitter:title']);
    });

    await test('seo helper generates ad, advertiser, and category meta', () => {
        const ad = seo.generateSeoMeta('ad', { id: adId, title: 'Phone', description: 'A phone' });
        const adv = seo.generateSeoMeta('advertiser', { id: advId, company_name: 'Co' });
        const cat = seo.generateSeoMeta('category', { name: 'Electronics', slug: 'electronics' });
        assert.ok(ad.canonical.includes(`/ads/${adId}`));
        assert.ok(adv.canonical.includes(`/advertisers/${advId}`));
        assert.ok(cat.canonical.includes('/categories/'));
        assert.strictEqual(ad.open_graph['og:type'], 'product');
    });

    await test('sitemap.xml includes homepage, categories, advertisers, and active ads', async () => {
        const res = await requestApp(app, 'GET', '/sitemap.xml');
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(/xml/i.test(res.type) || res.body.includes('<?xml'));
        assert.ok(res.body.includes('<urlset'));
        assert.ok(res.body.includes(seo.absoluteUrl('/')));
        assert.ok(res.body.includes('/categories'));
        assert.ok(res.body.includes('/advertisers'));
        assert.ok(res.body.includes(`/ads/${adId}`));
        assert.ok(res.body.includes(`/advertisers/${advId}`));
    });

    await test('robots.txt allows public pages and blocks admin/api/dashboard/operations', async () => {
        const res = await requestApp(app, 'GET', '/robots.txt');
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.body.includes('Allow: /'));
        assert.ok(res.body.includes('Allow: /ads'));
        assert.ok(res.body.includes('Allow: /categories'));
        assert.ok(res.body.includes('Allow: /advertisers'));
        assert.ok(res.body.includes('Disallow: /admin'));
        assert.ok(res.body.includes('Disallow: /api'));
        assert.ok(res.body.includes('Disallow: /dashboard'));
        assert.ok(res.body.includes('Disallow: /operations'));
        assert.ok(res.body.includes('Sitemap:'));
    });

    await test('structured data includes Product, Organization, and Breadcrumb', () => {
        const product = seo.jsonLdProduct({ id: adId, title: 'Phone', description: 'A phone' });
        const org = seo.jsonLdOrganization();
        const crumbs = seo.jsonLdBreadcrumb([
            { name: 'Home', path: '/' },
            { name: 'Ad', path: `/ads/${adId}` }
        ]);
        assert.strictEqual(product['@type'], 'Product');
        assert.strictEqual(org['@type'], 'Organization');
        assert.strictEqual(crumbs['@type'], 'BreadcrumbList');
        const html = seo.renderJsonLd([product, org, crumbs]);
        assert.ok(html.includes('application/ld+json'));
        assert.ok(html.includes('Product'));
    });

    await test('public ad page includes JSON-LD Product', async () => {
        const res = await requestApp(app, 'GET', `/ads/${adId}`);
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.body.includes('application/ld+json'));
        assert.ok(res.body.includes('"@type":"Product"') || res.body.includes('"@type": "Product"'));
        assert.ok(res.body.includes('og:title'));
        assert.ok(res.body.includes('canonical'));
        assert.ok(res.body.includes('Read-only'));
    });

    await test('categories index is public and read-only', async () => {
        const res = await requestApp(app, 'GET', '/categories');
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.body.includes('Categories'));
        assert.ok(res.body.includes('Read-only'));
        assert.ok(!/<form/i.test(res.body));
        assert.ok(res.body.includes(catName) || res.body.includes(seo.slugify(catName)));
    });

    await test('advertisers index is public and read-only', async () => {
        const res = await requestApp(app, 'GET', '/advertisers');
        assert.strictEqual(res.status, 200, res.body);
        assert.ok(res.body.includes('Advertisers'));
        assert.ok(res.body.includes('Read-only'));
        assert.ok(!/<form/i.test(res.body));
        assert.ok(res.body.includes(String(advId)));
    });

    await test('category and advertiser pages expose SEO meta', async () => {
        const catRes = await requestApp(app, 'GET', `/categories/${encodeURIComponent(seo.slugify(catName))}`);
        assert.strictEqual(catRes.status, 200, catRes.body);
        assert.ok(catRes.body.includes('canonical'));
        assert.ok(catRes.body.includes('BreadcrumbList') || catRes.body.includes('breadcrumb'));
        const advRes = await requestApp(app, 'GET', `/advertisers/${advId}`);
        assert.strictEqual(advRes.status, 200, advRes.body);
        assert.ok(advRes.body.includes('og:title'));
        assert.ok(advRes.body.includes('Organization'));
    });

    await test('GET /seo/status reports sitemap, robots, structured_data', async () => {
        const res = await requestApp(app, 'GET', '/seo/status');
        assert.strictEqual(res.status, 200, res.body);
        assert.strictEqual(res.json.sitemap, true);
        assert.strictEqual(res.json.robots, true);
        assert.strictEqual(res.json.structured_data, true);
    });

    cleanup();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed ? 1 : 0);
}

runSuite().catch((err) => {
    cleanup();
    console.error(err);
    process.exit(1);
});
