/**
 * Apply Adnazo rebrand to user-facing text (Phase 14.10)
 * Preserves: database paths, API route slugs, mobile storage key prefixes (@nexad/)
 * Skips: historical migration reports and prior-phase rebrand scripts
 */
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cursor']);
const EXT = new Set(['.md', '.html', '.json', '.js', '.tsx', '.ts', '.yml', '.yaml', '.xml', '.sh', '.conf']);
const SKIP_FILES = new Set([
    'apply-nexad-rebrand.js',
    'apply-adnaf-rebrand.js',
    'apply-adnazo-rebrand.js',
    'adnaf-branding-tests.js'
]);
const SKIP_PATH_FRAGMENTS = [
    'PHASE_14_9_ADNAF_REBRANDING_REPORT.md',
    'ADNAF_BRANDING_GUIDE.md',
    'ADNAF_IDENTITY_REPORT.md',
    'ADNAF_SEO_REPORT.md',
    'ADNAF_MOBILE_BRANDING_REPORT.md'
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
    return SKIP_PATH_FRAGMENTS.some((frag) => file.endsWith(frag));
}

function rebrandContent(content) {
    let c = content;

    const STORAGE_PLACEHOLDER = '__ADNAZO_STORAGE_PREFIX__';
    c = c.replace(/@nexad\//g, STORAGE_PLACEHOLDER);

    c = c.replace(/ADNAF/g, 'ADNAZO');
    c = c.replace(/Adnaf/g, 'Adnazo');
    c = c.replace(/adnaf\.com/g, 'adnazo.com');
    c = c.replace(/@adnaf\b/g, '@adnazo');
    c = c.replace(/\badnaf-mobile\b/g, 'adnazo-mobile');
    c = c.replace(/SERVICE_SLUG=\s*adnaf/g, 'SERVICE_SLUG=adnazo');
    c = c.replace(/service:\s*['"]adnaf['"]/g, "service: 'adnazo'");
    c = c.replace(/serviceSlug:\s*process\.env\.SERVICE_SLUG\s*\|\|\s*['"]adnaf['"]/g,
        "serviceSlug: process.env.SERVICE_SLUG || 'adnazo'");
    c = c.replace(/mobileApiLabel:\s*process\.env\.MOBILE_API_LABEL\s*\|\|\s*['"]adnaf-mobile['"]/g,
        "mobileApiLabel: process.env.MOBILE_API_LABEL || 'adnazo-mobile'");

    c = c.replace(new RegExp(STORAGE_PLACEHOLDER, 'g'), '@nexad/');

    return c;
}

let changed = 0;
for (const file of walk('.')) {
    if (shouldSkip(file)) continue;
    const orig = fs.readFileSync(file, 'utf8');
    const next = rebrandContent(orig);
    if (next !== orig) {
        fs.writeFileSync(file, next, 'utf8');
        changed++;
    }
}
console.log('Rebranded files:', changed);
