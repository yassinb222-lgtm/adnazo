/**
 * Phase 16.2A — Apply Stripe-inspired color palette across codebase.
 * Colors only — no layout/component changes.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

const REPLACEMENTS = [
    ['#2563eb', '#635BFF'],
    ['#2563EB', '#635BFF'],
    ['#1d4ed8', '#5148E5'],
    ['#1D4ED8', '#5148E5'],
    ['#1e40af', '#5148E5'],
    ['#0d6efd', '#635BFF'],
    ['#0D6EFD', '#635BFF'],
    ['#0b5ed7', '#5148E5'],
    ['#0a58ca', '#5148E5'],
    ['#1877f2', '#635BFF'],
    ['#635bff', '#635BFF'],
    ['#5851ed', '#5148E5'],
    ['#4f46e5', '#5148E5'],
    ['#4F46E5', '#5148E5'],
    ['#eceafe', '#F4F3FF'],
    ['#ECEAFE', '#F4F3FF'],
    ['#eef2ff', '#F4F3FF'],
    ['#00d4ff', '#00D4AA'],
    ['#00D4FF', '#00D4AA'],
    ['#00b8e6', '#00B894'],
    ['#e0f9ff', '#E6FBF5'],
    ['#f6f9fc', '#F8FAFC'],
    ['#f6f8fa', '#F8FAFC'],
    ['#f5f7fb', '#F8FAFC'],
    ['#f5f5f5', '#F8FAFC'],
    ['#f1f5f9', '#F8FAFC'],
    ['#e6ebf1', '#E5E7EB'],
    ['#e2e8f0', '#E5E7EB'],
    ['#d8dee9', '#E5E7EB'],
    ['#0fa958', '#16A34A'],
    ['#10b981', '#16A34A'],
    ['#22c55e', '#16A34A'],
    ['#198754', '#16A34A'],
    ['#059669', '#16A34A'],
    ['#2fbf71', '#22C55E'],
    ['#ffb020', '#F59E0B'],
    ['#ffc107', '#F59E0B'],
    ['#e5484d', '#DC2626'],
    ['#ef4444', '#DC2626'],
    ['#dc3545', '#DC2626'],
    ['#f26d6d', '#F87171'],
    ['#0f172a', '#0A2540'],
    ['#64748b', '#425466'],
    ['#475569', '#425466'],
    ['#697386', '#425466'],
    ['#3b82f6', '#635BFF'],
    ['rgba(99, 91, 255', 'rgba(99, 91, 255'],
];

const SKIP_DIRS = new Set(['node_modules', '.git', 'backups', 'uploads', 'dist', 'build']);
const EXT = new Set(['.css', '.html', '.js', '.ts', '.tsx', '.json', '.jsx']);

let filesChanged = 0;
let totalReplacements = 0;

function walk(dir, fn) {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
        const fp = path.join(dir, name);
        if (SKIP_DIRS.has(name)) continue;
        const st = fs.statSync(fp);
        if (st.isDirectory()) walk(fp, fn);
        else fn(fp);
    }
}

function applyFile(fp) {
    const ext = path.extname(fp).toLowerCase();
    if (!EXT.has(ext)) return;
    if (fp.includes('apply-color-palette.js')) return;
    if (fp.endsWith('COLOR_PALETTE_REPORT.md') || fp.endsWith('STRIPE_INSPIRED_THEME_REPORT.md')) return;

    let content = fs.readFileSync(fp, 'utf8');
    let changed = false;
    let count = 0;
    for (const [from, to] of REPLACEMENTS) {
        if (content.includes(from)) {
            const parts = content.split(from);
            const n = parts.length - 1;
            if (n > 0) {
                content = parts.join(to);
                count += n;
                changed = true;
            }
        }
    }
    if (changed) {
        fs.writeFileSync(fp, content);
        filesChanged++;
        totalReplacements += count;
    }
}

walk(path.join(ROOT, 'mobile-app'), applyFile);
walk(path.join(ROOT, 'public'), applyFile);
['manifest.json', 'index.html', 'login.html', 'register.html', 'sw.js', 'src/pwa.js', 'src/seo.js',
    'generate-pwa-icons.js', 'scripts/audit-enterprise.js', 'scripts/generate-blog.js',
    'wallet-dashboard.html', 'billing-dashboard.html', 'dashboard.html', 'pwa-dashboard.html',
    'offline.html', 'admin-financial-dashboard.html', 'admin-billing-dashboard.html',
    'advertiser-dashboard-v2.html', 'add-ad.html', 'create-ad-system.html', 'brand-directory.html',
    'brand-profile.html', 'ad-versions.html', 'src/stores/store-service.js'
].forEach(f => {
    const fp = path.join(ROOT, f);
    if (fs.existsSync(fp)) applyFile(fp);
});

// theme-color meta in public pages
walk(path.join(ROOT, 'public', 'pages'), applyFile);
walk(path.join(ROOT, 'public', 'blog'), applyFile);

console.log(`Color palette applied: ${filesChanged} files, ${totalReplacements} replacements`);
