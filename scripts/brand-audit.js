/**
 * Global Brand Audit Scanner (Phase 14.11)
 * Run: node scripts/brand-audit.js
 */
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cursor']);
const EXT = new Set(['.html', '.xml', '.txt', '.js', '.json', '.tsx', '.ts', '.md', '.css', '.yml', '.yaml', '.sh', '.conf', '.sql']);

const BRANDS = [
    { name: 'AdsMarket', patterns: [/AdsMarket/g, /Ads Market/g, /adsmarket\.com/g] },
    { name: 'Nexad', patterns: [/\bNexad\b/g, /\bNEXAD\b/g, /nexad\.com/g, /@nexad\b/g] },
    { name: 'Adnaf', patterns: [/\bAdnaf\b/g, /\bADNAF\b/g, /adnaf\.com/g, /@adnaf\b/g] }
];

const HISTORICAL_FRAGMENTS = [
    'PHASE_14_8', 'PHASE_14_9', 'PHASE_14_10', 'PHASE_14_11',
    'ADNAF_', 'NEXAD_', 'apply-nexad', 'apply-adnaf', 'apply-adnazo',
    'adnaf-branding-tests', 'BRAND_AUDIT', 'ADNAZO_FINAL'
];

const TEST_FRAGMENTS = ['test/', 'tests/', '.test.js', '.test.ts', 'branding-tests'];

const USER_FACING_DIRS = ['public/', 'mobile-app/src/screens', 'mobile-app/app.json', 'manifest.json', 'index.html', 'offline.html', 'sw.js'];

function walk(dir, files = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(ent.name)) continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p, files);
        else if (EXT.has(path.extname(ent.name).toLowerCase())) files.push(p);
    }
    return files;
}

function classify(file, brand) {
    const norm = file.replace(/\\/g, '/');
    if (HISTORICAL_FRAGMENTS.some((f) => norm.includes(f))) return 'historical';
    if (TEST_FRAGMENTS.some((f) => norm.includes(f))) return 'test';
    if (norm.includes('legacyAppName') || norm.endsWith('branding.js') || norm.endsWith('branding.ts')) return 'internal';
    if (USER_FACING_DIRS.some((d) => norm.includes(d)) || /\.html$/.test(norm)) return 'user-facing';
    if (norm.includes('infrastructure/') || norm.includes('src/') || norm.includes('scripts/')) return 'internal';
    if (norm.includes('.md')) return 'historical';
    return 'internal';
}

const files = walk('.');
const findings = { 'AdsMarket': [], Nexad: [], Adnaf: [] };
let totalScanned = files.length;

for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    for (const brand of BRANDS) {
        for (const pattern of brand.patterns) {
            const matches = content.match(pattern);
            if (matches) {
                const category = classify(file, brand.name);
                findings[brand.name].push({
                    file: file.replace(/\\/g, '/'),
                    category,
                    count: matches.length
                });
                break;
            }
        }
    }
}

const summary = {
    totalFilesScanned: totalScanned,
    byBrand: {},
    byCategory: { 'user-facing': 0, internal: 0, historical: 0, test: 0 }
};

for (const [brand, items] of Object.entries(findings)) {
    const cats = { 'user-facing': 0, internal: 0, historical: 0, test: 0 };
    items.forEach((i) => { cats[i.category] = (cats[i.category] || 0) + i.count; });
    summary.byBrand[brand] = { files: items.length, categories: cats };
    for (const [cat, n] of Object.entries(cats)) summary.byCategory[cat] = (summary.byCategory[cat] || 0) + n;
}

console.log(JSON.stringify({ summary, findings }, null, 2));
