/**
 * Apply Nexad rebrand to user-facing text (Phase 14.8)
 * Preserves: database paths, API route slugs, package identifiers
 */
const fs = require('fs');
const path = require('path');

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', '.cursor']);
const EXT = new Set(['.md', '.html', '.json', '.js', '.tsx', '.ts', '.yml', '.yaml', '.xml', '.sh', '.conf']);
const SKIP_FILES = ['apply-nexad-rebrand.js', 'branding.js', 'branding.ts', 'branding-tests.js'];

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
    if (SKIP_FILES.includes(base)) return content;

    let c = content;
    c = c.replace(/AdsMarket/g, 'Nexad');
    c = c.replace(/Ads Market/g, 'Nexad');
    c = c.replace(/@adsmarket/gi, '@nexad');
    c = c.replace(/DATABASE_URL=\.\/Nexad\.db/g, 'DATABASE_URL=./adsmarket.db');
    c = c.replace(/\.\/Nexad\.db/g, './adsmarket.db');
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
