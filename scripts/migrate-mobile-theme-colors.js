/**
 * Phase 16.2 — Replace hardcoded hex in mobile themed StyleSheets with colors.* tokens
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'mobile-app', 'src');

const MAP = [
    [/#635BFF\b/gi, 'colors.primary'],
    [/#5148E5\b/gi, 'colors.primaryHover'],
    [/#7A73FF\b/gi, 'colors.primaryHover'],
    [/#1e293b\b/gi, 'colors.textPrimary'],
    [/#0A2540\b/gi, 'colors.textPrimary'],
    [/#425466\b/gi, 'colors.textSecondary'],
    [/#94a3b8\b/gi, 'colors.textSecondary'],
    [/#B8C0D4\b/gi, 'colors.textSecondary'],
    [/#E5E7EB\b/gi, 'colors.border'],
    [/#2A3553\b/gi, 'colors.border'],
    [/#DC2626\b/gi, 'colors.error'],
    [/#F87171\b/gi, 'colors.error'],
    [/#16A34A\b/gi, 'colors.success'],
    [/#22C55E\b/gi, 'colors.success'],
    [/#F59E0B\b/gi, 'colors.warning'],
    [/#FBBF24\b/gi, 'colors.warning'],
    [/#fff\b/gi, 'colors.white'],
    [/#ffffff\b/gi, 'colors.white'],
    [/#FFFFFF\b/g, 'colors.white'],
    [/#eff6ff\b/gi, 'colors.primaryLight'],
    [/#F4F3FF\b/gi, 'colors.primaryLight'],
    [/#1A2236\b/gi, 'colors.primaryLight'],
    [/#fef2f2\b/gi, 'colors.primaryLight'],
    [/#666\b/gi, 'colors.textSecondary'],
    [/#444\b/gi, 'colors.textSecondary'],
    [/#333\b/gi, 'colors.textPrimary'],
    [/#888\b/gi, 'colors.textSecondary'],
    [/#999\b/gi, 'colors.textSecondary'],
    [/#27ae60\b/gi, 'colors.success'],
    [/#e8e6ff\b/gi, 'colors.primaryLight'],
];

function walk(dir, fn) {
    for (const name of fs.readdirSync(dir)) {
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) walk(fp, fn);
        else if (fp.endsWith('.tsx')) fn(fp);
    }
}

let count = 0;
walk(ROOT, (fp) => {
    let c = fs.readFileSync(fp, 'utf8');
    if (!c.includes('useThemedStyles') && fp.endsWith('LoadingSpinner.tsx') === false) return;

    const orig = c;
    for (const [re, rep] of MAP) {
        c = c.replace(re, rep);
    }
    if (c !== orig) {
        fs.writeFileSync(fp, c);
        count++;
        console.log('Updated:', path.relative(ROOT, fp));
    }
});

console.log(`Mobile color migration: ${count} file(s).`);
