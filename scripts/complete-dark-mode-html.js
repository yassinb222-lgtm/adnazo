/**
 * Phase 16.2 — Ensure all HTML pages load colors.css + dark-mode.css
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SKIP = new Set(['node_modules', '.git', 'mobile-app']);

const THEME_SCRIPT = `<script>(function(){if(localStorage.getItem('adsMarketTheme')==='dark'){document.documentElement.classList.add('dark');document.body.classList.add('dark','dark-mode');}})();</script>`;

const CSS_REPLACEMENTS = [
    [/background:\s*white\b/gi, 'background:var(--bg-card)'],
    [/background:\s*#fff(f{2})?\b/gi, 'background:var(--bg-card)'],
    [/background-color:\s*white\b/gi, 'background-color:var(--bg-card)'],
    [/background-color:\s*#fff(f{2})?\b/gi, 'background-color:var(--bg-card)'],
    [/background:\s*#F8FAFC\b/gi, 'background:var(--bg-secondary)'],
    [/background:\s*#f8fafc\b/gi, 'background:var(--bg-secondary)'],
    [/color:\s*#334155\b/gi, 'color:var(--text-secondary)'],
    [/color:\s*#1e293b\b/gi, 'color:var(--text-primary)'],
    [/border:\s*1px solid #ddd\b/gi, 'border:1px solid var(--border-color)'],
    [/border:\s*1px solid #e5e7eb\b/gi, 'border:1px solid var(--border-color)'],
];

function relCssPath(fromFile, cssFile) {
    const fromDir = path.dirname(fromFile);
    const rel = path.relative(fromDir, path.join(ROOT, cssFile)).replace(/\\/g, '/');
    return rel.startsWith('.') ? rel : './' + rel;
}

function injectCssLinks(content, fp) {
    if (content.includes('dark-mode.css')) return content;

    const colorsHref = relCssPath(fp, 'styles/colors.css');
    const darkHref = relCssPath(fp, 'styles/dark-mode.css');
    const links = `<link rel="stylesheet" href="${colorsHref}" />\n<link rel="stylesheet" href="${darkHref}" />`;

    if (content.includes('<head>')) {
        return content.replace('<head>', `<head>\n${links}`);
    }
    if (content.includes('<style>')) {
        return content.replace('<style>', `${links}\n<style>`);
    }
    return content;
}

function injectThemeScript(content) {
    if (content.includes('adsMarketTheme')) return content;
    return content.replace(/<body([^>]*)>/, `<body$1>${THEME_SCRIPT}`);
}

function walk(dir, fn) {
    if (!fs.existsSync(dir)) return;
    for (const name of fs.readdirSync(dir)) {
        if (SKIP.has(name)) continue;
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) walk(fp, fn);
        else fn(fp);
    }
}

let patched = 0;
walk(ROOT, (fp) => {
    if (!fp.endsWith('.html')) return;
    let c = fs.readFileSync(fp, 'utf8');
    const orig = c;
    c = injectCssLinks(c, fp);
    c = injectThemeScript(c);
    for (const [re, rep] of CSS_REPLACEMENTS) {
        c = c.replace(re, rep);
    }
    if (c !== orig) {
        fs.writeFileSync(fp, c);
        patched++;
        console.log('Patched:', path.relative(ROOT, fp));
    }
});

console.log(`Done. ${patched} HTML file(s) updated.`);
