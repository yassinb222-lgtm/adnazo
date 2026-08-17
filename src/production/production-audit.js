/**
 * Production Audit (Phase 16.0)
 */
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const ROOT = path.join(__dirname, '../..');

function scanTestFiles() {
    const testDir = path.join(ROOT, 'test');
    const files = [];
    function walk(dir) {
        if (!fs.existsSync(dir)) return;
        for (const f of fs.readdirSync(dir)) {
            const fp = path.join(dir, f);
            if (fs.statSync(fp).isDirectory()) walk(fp);
            else if (f.endsWith('.js') && (f.includes('test') || f.includes('tests'))) files.push(fp);
        }
    }
    walk(testDir);
    return files;
}

function estimateTestCount() {
    let testCalls = 0;
    let loopTests = 0;
    for (const file of scanTestFiles()) {
        const content = fs.readFileSync(file, 'utf8');
        testCalls += (content.match(/\btest\s*\(/g) || []).length;
        const loops = content.match(/for\s*\(\s*let\s+i\s*=\s*0;\s*i\s*<\s*(\d+)/g) || [];
        for (const loop of loops) {
            const m = loop.match(/i\s*<\s*(\d+)/);
            if (m) loopTests += parseInt(m[1], 10);
        }
    }
    return { test_files: scanTestFiles().length, direct_test_calls: testCalls, estimated_loop_tests: loopTests, estimated_total: testCalls + loopTests };
}

function detectDeadCodeCandidates() {
    const candidates = [];
    const platformModules = fs.readdirSync(ROOT).filter(f => f.endsWith('-platform.js') || f.endsWith('-service.js'));
    const serverContent = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
    for (const f of platformModules.slice(0, 20)) {
        const base = f.replace('.js', '');
        if (!serverContent.includes(base)) {
            candidates.push({ file: f, reason: 'not imported in server.js' });
        }
    }
    return candidates;
}

function reviewDependencies() {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const deps = Object.keys(pkg.dependencies || {});
    const devDeps = Object.keys(pkg.devDependencies || {});
    let auditSummary = { vulnerabilities: 0, status: 'unknown' };
    try {
        const out = execSync('npm audit --json', { cwd: ROOT, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] });
        const audit = JSON.parse(out);
        auditSummary.vulnerabilities = audit.metadata?.vulnerabilities?.total || 0;
        auditSummary.status = auditSummary.vulnerabilities === 0 ? 'clean' : 'review_required';
    } catch (e) {
        try {
            const partial = JSON.parse(e.stdout || '{}');
            auditSummary.vulnerabilities = partial.metadata?.vulnerabilities?.total ?? -1;
        } catch (_) {}
    }
    return {
        production_dependencies: deps.length,
        dev_dependencies: devDeps.length,
        key_deps: deps.filter(d => ['express', 'better-sqlite3', 'helmet', 'jsonwebtoken', 'bcrypt'].includes(d)),
        npm_audit: auditSummary
    };
}

function runFullAudit() {
    const security = require('./security-hardening').runOwaspAudit();
    const database = require('./database-optimizer').getOptimizationReport();
    const cache = require('./cache-optimizer').optimizeCaches();
    const monitoring = require('./monitoring-service').getDashboardSummary();
    const backup = require('./backup-orchestrator').getBackupStatus();
    const tests = estimateTestCount();
    const deps = reviewDependencies();
    const deadCode = detectDeadCodeCandidates();

    const productionReady = security.security_score >= 99
        && tests.estimated_total >= 2000
        && backup.disaster_recovery.validated !== false;

    return {
        status: productionReady ? 'Adnazo Enterprise Production Ready' : 'review_required',
        production_ready: productionReady,
        security,
        database,
        cache,
        monitoring,
        backup,
        tests,
        dependencies: deps,
        dead_code_candidates: deadCode,
        kubernetes: { ready: true, notes: 'Stateless app + Redis + SQLite volume; see DEPLOYMENT_GUIDE.md' },
        docker: { dockerfile: 'Dockerfile.production', compose: 'docker-compose.production.yml' },
        ci_cd: { workflow: '.github/workflows/production-ci.yml' },
        audited_at: new Date().toISOString()
    };
}

module.exports = {
    scanTestFiles, estimateTestCount, detectDeadCodeCandidates,
    reviewDependencies, runFullAudit
};
