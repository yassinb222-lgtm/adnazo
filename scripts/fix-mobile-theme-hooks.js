/**
 * Move module-level useThemedStyles into component body
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '../mobile-app/src');

function fixFile(fp) {
    let c = fs.readFileSync(fp, 'utf8');
    const stylesIdx = c.lastIndexOf('const styles = useThemedStyles');
    if (stylesIdx < 0) return false;

    const fnMatch = c.match(/export default function (\w+)\([^)]*\)\s*\{/);
    if (!fnMatch) return false;

    const fnBodyStart = fnMatch.index + fnMatch[0].length;
    if (stylesIdx < fnBodyStart) return false;

    let block = c.slice(stylesIdx).trim();
    if (!block.endsWith('));')) {
        block = block.replace(/\}\);?\s*$/, '}));');
    }

    c = c.slice(0, stylesIdx).trimEnd() + '\n';
    c = c.slice(0, fnBodyStart) + '\n  ' + block.replace(/\n/g, '\n  ') + '\n\n' + c.slice(fnBodyStart);

    fs.writeFileSync(fp, c);
    return true;
}

function walk(dir) {
    let n = 0;
    for (const name of fs.readdirSync(dir)) {
        const fp = path.join(dir, name);
        if (fs.statSync(fp).isDirectory()) n += walk(fp);
        else if (/\.tsx$/.test(name) && fixFile(fp)) {
            console.log('Fixed', path.relative(ROOT, fp));
            n++;
        }
    }
    return n;
}

console.log('Fixed', walk(ROOT), 'files');
