/**
 * Adnazo Domain Consolidation (Phase 14.11)
 * Replaces legacy adsmarket.com URLs with adnazo.com in user-facing surfaces.
 * Preserves: database paths, nginx config filenames, historical phase reports
 */
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cursor']);
const EXT = new Set(['.html', '.xml', '.txt', '.js', '.json', '.tsx', '.ts', '.sh', '.conf']);
const SKIP_FILES = new Set([
    'apply-nexad-rebrand.js',
    'apply-adnaf-rebrand.js',
    'apply-adnazo-rebrand.js',
    'apply-adnazo-domain-consolidation.js',
    'brand-audit.js',
    'adnaf-branding-tests.js'
]);
const SKIP_PATH_FRAGMENTS = [
    'PHASE_14_9_ADNAF_REBRANDING_REPORT.md',
    'PHASE_14_10_ADNAZO_BRANDING_REPORT.md',
    'ADNAF_BRANDING_GUIDE.md',
    'ADNAF_IDENTITY_REPORT.md',
    'ADNAF_SEO_REPORT.md',
    'ADNAF_MOBILE_BRANDING_REPORT.md',
    'migrations/',
    'database-migration',
    'database-rollback',
    '.sql'
];

function walk(dir, files = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(ent.name)) continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p, files);
        else if (EXT.has(path.extname(ent.name).toLowerCase())) files.push(p);
    }
    return files;
}

function shouldSkip(file) {
    const base = path.basename(file);
    if (SKIP_FILES.has(base)) return true;
    const norm = file.replace(/\\/g, '/');
    return SKIP_PATH_FRAGMENTS.some((frag) => norm.includes(frag));
}

function consolidateContent(content) {
    return content
        .replace(/https:\/\/api\.adsmarket\.com/g, 'https://api.adnazo.com')
        .replace(/api\.adsmarket\.com/g, 'api.adnazo.com')
        .replace(/https:\/\/adsmarket\.com/g, 'https://adnazo.com')
        .replace(/adsmarket\.com/g, 'adnazo.com');
}

let changed = 0;
const fixed = [];
for (const file of walk('.')) {
    if (shouldSkip(file)) continue;
    const orig = fs.readFileSync(file, 'utf8');
    if (!orig.includes('adsmarket.com')) continue;
    const next = consolidateContent(orig);
    if (next !== orig) {
        fs.writeFileSync(file, next, 'utf8');
        changed++;
        fixed.push(file);
    }
}
console.log('Domain consolidation — files updated:', changed);
fixed.forEach((f) => console.log('  fixed:', f.replace(/\\/g, '/')));
