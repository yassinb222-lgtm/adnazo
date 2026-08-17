/**
 * Phase 16.2 — Fix dark mode across HTML pages (colors only)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKIP = new Set(['node_modules', '.git']);

const REPLACEMENTS = [
    [/background:\s*white\b/gi, 'background:var(--bg-card,var(--surface,#fff))'],
    [/background:\s*#fff\b/gi, 'background:var(--bg-card,var(--surface,#fff))'],
    [/background:\s*#ffffff\b/gi, 'background:var(--bg-card,var(--surface,#fff))'],
    [/background-color:\s*white\b/gi, 'background-color:var(--bg-card,var(--surface,#fff))'],
    [/background-color:\s*#fff\b/gi, 'background-color:var(--bg-card,var(--surface,#fff))'],
    [/color:\s*#334155\b/gi, 'color:var(--text-secondary)'],
    [/border:\s*1px solid #e5e7eb\b/gi, 'border:1px solid var(--border-color)'],
];

function walk(dir, fn) {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
        if (SKIP.has(name)) continue;
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) walk(fp, fn);
        else fn(fp);
    }
}

function patchHtml(fp) {
    if (!fp.endsWith('.html')) return;
    let c = fs.readFileSync(fp, 'utf8');
    let changed = false;

    if (!c.includes('styles/colors.css') && !c.includes('../../styles/colors.css')) {
        if (c.includes('launch.css')) {
            c = c.replace(
                /<link rel="stylesheet" href="[^"]*launch\.css"[^>]*>/,
                (m) => `${m}\n<link rel="stylesheet" href="../../styles/colors.css" />\n<link rel="stylesheet" href="../../styles/dark-mode.css" />`
            );
            changed = true;
        } else if (c.includes('style.css') && !c.includes('dark-mode.css')) {
            c = c.replace(
                /<link rel="stylesheet" href="style\.css"[^>]*>/,
                '<link rel="stylesheet" href="styles/colors.css" />\n<link rel="stylesheet" href="style.css" />\n<link rel="stylesheet" href="styles/dark-mode.css" />'
            );
            changed = true;
        }
    }

    if (c.includes("classList.toggle('dark')") && !c.includes('adsMarketTheme')) {
        c = c.replace(
            /document\.body\.classList\.toggle\('dark'\)/g,
            `(function(){const d=document.body.classList.toggle('dark');document.body.classList.toggle('dark-mode',d);localStorage.setItem('adsMarketTheme',d?'dark':'light');const m=document.querySelector('meta[name=theme-color]');if(m)m.content=d?'#0A0F1C':'#635BFF';})()`
        );
        changed = true;
    }

    if (!c.includes('adsMarketTheme') && c.includes('<body')) {
        const script = `<script>if(localStorage.getItem('adsMarketTheme')==='dark'){document.body.classList.add('dark','dark-mode');}</script>`;
        if (!c.includes(script)) {
            c = c.replace(/<body([^>]*)>/, `<body$1>${script}`);
            changed = true;
        }
    }

    for (const [re, rep] of REPLACEMENTS) {
        if (re.test(c)) {
            c = c.replace(re, rep);
            changed = true;
        }
    }

    if (changed) fs.writeFileSync(fp, c);
}

walk(ROOT, patchHtml);
['login.html', 'register.html', 'dashboard.html', 'wallet-dashboard.html', 'billing-dashboard.html',
    'pwa-dashboard.html', 'admin-financial-dashboard.html', 'admin-billing-dashboard.html',
    'advertiser-dashboard-v2.html', 'add-ad.html', 'create-ad-system.html', 'brand-directory.html',
    'brand-profile.html', 'ad-versions.html', 'offline.html'
].forEach(f => {
    const fp = path.join(ROOT, f);
    if (fs.existsSync(fp)) patchHtml(fp);
});

console.log('Dark mode HTML patches applied.');
