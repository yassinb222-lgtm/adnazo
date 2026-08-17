/**
 * Phase 16.4 — Fix quoted theme token literals ('colors.primary' → colors.primary)
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', 'mobile-app', 'src');
let count = 0;

function walk(dir) {
    for (const name of fs.readdirSync(dir)) {
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) walk(fp);
        else if (fp.endsWith('.tsx') || fp.endsWith('.ts')) {
            let c = fs.readFileSync(fp, 'utf8');
            const orig = c;
            c = c.replace(/'colors\.([a-zA-Z]+)'/g, 'colors.$1');
            if (c !== orig) {
                fs.writeFileSync(fp, c);
                count++;
            }
        }
    }
}

walk(ROOT);
console.log(`Fixed ${count} mobile theme string literal file(s).`);
