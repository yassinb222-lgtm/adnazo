/**
 * Phase 16.2 — Mobile dark theme: replace static white backgrounds with themed colors
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../mobile-app/src');

function patchFile(fp) {
    let c = fs.readFileSync(fp, 'utf8');
    if (!/backgroundColor:\s*['"]#(fff|ffffff|FFF|FFFFFF)['"]/i.test(c)) return false;
    if (c.includes('useThemedStyles')) return false;

    const rel = path.relative(path.dirname(fp), path.join(ROOT, 'theme/useThemeColors')).replace(/\\/g, '/');
    const importPath = rel.startsWith('.') ? rel : `./${rel}`;

    if (!c.includes('useThemedStyles')) {
        c = c.replace(
            /^import React[^\n]*\n/m,
            (m) => `${m}import { useThemedStyles } from '${importPath}';\n`
        );
        if (!c.includes('useThemedStyles')) {
            c = `import { useThemedStyles } from '${importPath}';\n` + c;
        }
    }

    c = c.replace(/backgroundColor:\s*['"]#fff['"]/gi, 'backgroundColor: colors.card');
    c = c.replace(/backgroundColor:\s*['"]#ffffff['"]/gi, 'backgroundColor: colors.card');
    c = c.replace(/backgroundColor:\s*['"]#FFF['"]/gi, 'backgroundColor: colors.card');
    c = c.replace(/backgroundColor:\s*['"]#FFFFFF['"]/gi, 'backgroundColor: colors.card');
    c = c.replace(/backgroundColor:\s*['"]#F8FAFC['"]/gi, 'backgroundColor: colors.backgroundSecondary');
    c = c.replace(/backgroundColor:\s*['"]#f8fafc['"]/gi, 'backgroundColor: colors.backgroundSecondary');
    c = c.replace(/backgroundColor:\s*['"]#F5F7FB['"]/gi, 'backgroundColor: colors.backgroundSecondary');
    c = c.replace(/backgroundColor:\s*['"]#f5f7fb['"]/gi, 'backgroundColor: colors.backgroundSecondary');
    c = c.replace(/borderColor:\s*['"]#E5E7EB['"]/gi, 'borderColor: colors.border');

    if (/const styles = StyleSheet\.create/.test(c)) {
        c = c.replace(
            /const styles = StyleSheet\.create\(\{/,
            'const styles = useThemedStyles((colors) => StyleSheet.create({'
        );
        c = c.replace(/\}\);\s*\n(?=export default)/, '}));\n\n');
    }

    fs.writeFileSync(fp, c);
    return true;
}

function walk(dir) {
    let n = 0;
    for (const name of fs.readdirSync(dir)) {
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) n += walk(fp);
        else if (/\.tsx$/.test(name) && patchFile(fp)) {
            console.log('  ', path.relative(ROOT, fp));
            n++;
        }
    }
    return n;
}

const count = walk(ROOT);
console.log(`Mobile themed: ${count} files`);
