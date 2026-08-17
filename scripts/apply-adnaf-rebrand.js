/**
 * Apply Adnaf rebrand to user-facing text (Phase 14.9)
 * Preserves: database paths, API route slugs, mobile storage key prefixes (@nexad/)
 */
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cursor']);
const EXT = new Set(['.md', '.html', '.json', '.js', '.tsx', '.ts', '.yml', '.yaml', '.xml', '.sh', '.conf']);
const SKIP_FILES = new Set([
    'apply-nexad-rebrand.js',
    'apply-adnaf-rebrand.js'
]);

function walk(dir, files = []) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        if (SKIP_DIRS.has(ent.name)) continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(p, files);
        else if (EXT.has(path.extname(ent.name).toLowerCase())) files.push(p);
    }
    return files;
}

function rebrandContent(content, file) {
    const base = path.basename(file);
    if (SKIP_FILES.has(base)) return content;

    let c = content;

    // Protect mobile storage key prefixes (backward compatibility)
    const STORAGE_PLACEHOLDER = '__ADNAF_STORAGE_PREFIX__';
    c = c.replace(/@nexad\//g, STORAGE_PLACEHOLDER);

    // Brand name replacements (user-facing)
    c = c.replace(/NEXAD/g, 'ADNAF');
    c = c.replace(/Nexad/g, 'Adnaf');
    c = c.replace(/nexad\.com/g, 'adnaf.com');
    c = c.replace(/@nexad\b/g, '@adnaf');
    c = c.replace(/\bnexad-mobile\b/g, 'adnaf-mobile');
    c = c.replace(/(['"])\s*nexad\s*(['"])/g, '$1adnaf$2');
    c = c.replace(/SERVICE_SLUG=\s*nexad/g, 'SERVICE_SLUG=adnaf');
    c = c.replace(/service:\s*['"]nexad['"]/g, "service: 'adnaf'");
    c = c.replace(/serviceSlug:\s*process\.env\.SERVICE_SLUG\s*\|\|\s*['"]nexad['"]/g,
        "serviceSlug: process.env.SERVICE_SLUG || 'adnaf'");
    c = c.replace(/mobileApiLabel:\s*process\.env\.MOBILE_API_LABEL\s*\|\|\s*['"]nexad-mobile['"]/g,
        "mobileApiLabel: process.env.MOBILE_API_LABEL || 'adnaf-mobile'");

    // Restore protected storage prefixes
    c = c.replace(new RegExp(STORAGE_PLACEHOLDER, 'g'), '@nexad/');

    return c;
}

let changed = 0;
for (const file of walk('.')) {
    const orig = fs.readFileSync(file, 'utf8');
    const next = rebrandContent(orig, file);
    if (next !== orig) {
        fs.writeFileSync(file, next, 'utf8');
        changed++;
    }
}
console.log('Rebranded files:', changed);
