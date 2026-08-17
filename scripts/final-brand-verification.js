/**
 * Phase 14.12 — Final Production Brand Verification Scanner
 * Run: node scripts/final-brand-verification.js
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cursor']);
const EXT = new Set(['.html', '.xml', '.txt', '.js', '.json', '.tsx', '.ts', '.md', '.css', '.yml', '.yaml', '.sh', '.conf', '.sql']);

const BRANDS = ['AdsMarket', 'Ads Market', 'Nexad', 'NEXAD', 'Adnaf', 'ADNAF'];
const DOMAINS = ['adsmarket.com', 'nexad.com', 'adnaf.com'];

const HISTORICAL = [
    'PHASE_14_8', 'PHASE_14_9', 'PHASE_14_10', 'PHASE_14_11',
    'ADNAF_', 'NEXAD_', 'apply-nexad', 'apply-adnaf', 'apply-adnazo',
    'adnaf-branding-tests', 'BRAND_AUDIT', 'ADNAZO_FINAL', 'DOMAIN_CONFIGURATION',
    'SEO_FINAL', 'MOBILE_BRANDING_VALIDATION', 'FINAL_BRAND', 'FINAL_DOMAIN', 'FINAL_PRODUCTION'
];

const TEST_ONLY = ['test/', 'tests/', '.test.js', '.test.ts', 'brand-audit.js', 'final-brand-verification.js'];

const USER_FACING_PATHS = [
    /^public\//, /^index\.html$/, /^login\.html$/, /^register\.html$/, /^details\.html$/,
    /^dashboard\.html$/, /^manifest\.json$/, /^offline\.html$/, /^sw\.js$/, /^c$/,
    /^mobile-app\/src\/screens\//, /^mobile-app\/app\.json$/, /^mobile-app\/src\/config\/branding/,
    /^src\/seo\.js$/, /^src\/config\/branding/, /^infrastructure\/email-service/, /^infrastructure\/sms-service/,
    /\.html$/
];

function walk(dir, files = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(ent.name)) continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p, files);
        else if (EXT.has(path.extname(ent.name).toLowerCase()) || ent.name === 'c') files.push(p);
    }
    return files;
}

function classify(file) {
    const norm = file.replace(/\\/g, '/').replace(/^\.\//, '');
    if (HISTORICAL.some((f) => norm.includes(f))) return 'historical';
    if (TEST_ONLY.some((f) => norm.includes(f))) return 'test';
    if (norm.endsWith('branding.js') || norm.endsWith('branding.ts')) return 'internal';
    if (norm.includes('migrations/') || norm.endsWith('.sql')) return 'internal';
    if (norm.includes('styles/') && norm.endsWith('.css')) return 'internal';
    if (norm.includes('infrastructure/') && !norm.includes('email') && !norm.includes('sms')) return 'internal';
    if (USER_FACING_PATHS.some((re) => re.test(norm))) return 'user-facing';
    if (norm.endsWith('.md')) return 'historical';
    return 'internal';
}

function scanFile(file) {
    const content = fs.readFileSync(file, 'utf8');
    const norm = file.replace(/\\/g, '/').replace(/^\.\//, '');
    const category = classify(norm);
    const hits = [];
    for (const brand of BRANDS) {
        if (content.includes(brand)) hits.push({ type: 'brand', value: brand });
    }
    for (const domain of DOMAINS) {
        if (content.includes(domain)) hits.push({ type: 'domain', value: domain });
    }
    if (hits.length === 0) return null;
    return { file: norm, category, hits };
}

const files = walk('.');
const results = { userFacing: [], internal: [], historical: [], test: [] };
let totalHits = 0;

for (const file of files) {
    const r = scanFile(file);
    if (!r) continue;
    totalHits += r.hits.length;
    results[r.category === 'user-facing' ? 'userFacing' : r.category].push(r);
}

const userFacingBrandCount = results.userFacing.filter((r) => r.hits.some((h) => h.type === 'brand')).length;
const userFacingDomainCount = results.userFacing.filter((r) => r.hits.some((h) => h.type === 'domain')).length;

const report = {
    scannedAt: new Date().toISOString(),
    totalFilesScanned: files.length,
    totalHits,
    userFacingViolations: results.userFacing.length,
    userFacingBrandFiles: userFacingBrandCount,
    userFacingDomainFiles: userFacingDomainCount,
    internal: results.internal.length,
    historical: results.historical.length,
    test: results.test.length,
    userFacing: results.userFacing,
    internalFiles: results.internal.map((r) => r.file),
    historicalFiles: results.historical.map((r) => r.file),
    testFiles: results.test.map((r) => r.file),
    pass: results.userFacing.length === 0
};

// Runtime branding check (no server required)
const branding = require('../src/config/branding');
report.runtime = {
    appName: branding.appName,
    companyName: branding.companyName,
    siteUrl: branding.siteUrl,
    emailFrom: branding.getEmailFrom(),
    welcomeSubject: branding.getWelcomeEmailSubject(),
    notificationTitle: branding.getDefaultNotificationTitle(),
    orgSchemaName: branding.getOrganizationSchema().name,
    smsSample: branding.getVerificationSmsMessage('000000')
};

const seo = require('../src/seo');
const seoHead = seo.generateSeoHead({ title: 'Home', description: 'Test', path: '/' });
report.runtime.seoContainsAdnazo = seoHead.includes('Adnazo');
report.runtime.seoHasLegacyDomain = /adsmarket\.com|nexad\.com|adnaf\.com/.test(seoHead);

console.log(JSON.stringify(report, null, 2));
process.exit(report.pass && branding.appName === 'Adnazo' ? 0 : 1);
