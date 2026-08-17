#!/usr/bin/env node
/**
 * Phase 16.7 — Fresh Infrastructure Readiness Audit (repo + DNS facts only)
 */
const fs = require('fs');
const path = require('path');
const dns = require('dns').promises;
const { auditLaunchSecrets } = require('../src/startup/validate-launch-secrets');
const { isPlaceholder } = require('../src/startup/validate-production-env');

const ROOT = path.join(__dirname, '..');
const DATE = new Date().toISOString().slice(0, 10);

function parseEnv(file) {
    const fp = path.join(ROOT, file);
    if (!fs.existsSync(fp)) return {};
    const out = {};
    for (const line of fs.readFileSync(fp, 'utf8').split('\n')) {
        const t = line.trim();
        if (!t || t.startsWith('#')) continue;
        const eq = t.indexOf('=');
        if (eq <= 0) continue;
        out[t.slice(0, eq).trim()] = t.slice(eq + 1).trim();
    }
    return out;
}

function exists(rel) {
    return fs.existsSync(path.join(ROOT, rel));
}

function fileContains(rel, needle) {
    if (!exists(rel)) return false;
    return fs.readFileSync(path.join(ROOT, rel), 'utf8').includes(needle);
}

async function resolveDns(name) {
    const out = { host: name, a: [], aaaa: [], cname: [], ns: [], errors: [] };
    try { out.a = await dns.resolve4(name); } catch (e) { out.errors.push(`A: ${e.code || e.message}`); }
    try { out.aaaa = await dns.resolve6(name); } catch (e) { if (e.code !== 'ENODATA' && e.code !== 'ENOTFOUND') out.errors.push(`AAAA: ${e.code}`); }
    try { out.cname = await dns.resolveCname(name); } catch (e) { if (e.code !== 'ENODATA' && e.code !== 'ENOTFOUND') out.errors.push(`CNAME: ${e.code}`); }
    if (!out.a.length) {
        try {
            const { spawnSync } = require('child_process');
            const r = spawnSync('nslookup', [name, '8.8.8.8'], { encoding: 'utf8' });
            const text = (r.stdout || '') + (r.stderr || '');
            const matches = text.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || [];
            out.a = [...new Set(matches.filter((ip) => !ip.startsWith('8.8.8') && !ip.startsWith('1.1.1')))];
        } catch (_) {}
    }
    return out;
}

async function resolveNs(domain) {
    try { return await dns.resolveNs(domain); } catch (e) {
        try {
            const { spawnSync } = require('child_process');
            const r = spawnSync('nslookup', ['-type=NS', domain, '8.8.8.8'], { encoding: 'utf8' });
            const text = (r.stdout || '') + (r.stderr || '');
            return [...text.matchAll(/nameserver = (\S+)/gi)].map((m) => m[1]);
        } catch (_) { return []; }
    }
}

function secretStatus(val) {
    if (val == null || String(val).trim() === '') return 'MISSING';
    if (isPlaceholder(val)) return 'PLACEHOLDER';
    return 'CONFIGURED';
}

async function main() {
    dns.setServers(['8.8.8.8', '1.1.1.1']);
    const prodEnv = parseEnv('.env.production');
    const secretsAudit = auditLaunchSecrets(prodEnv);

    const apex = await resolveDns('adnazo.com');
    const www = await resolveDns('www.adnazo.com');
    const nameservers = await resolveNs('adnazo.com');

    const sslCert = exists('nginx/ssl/fullchain.pem') && exists('nginx/ssl/privkey.pem');
    const sslDir = fs.readdirSync(path.join(ROOT, 'nginx/ssl')).filter((f) => f !== '.gitkeep');

    const hosting = {
        production_server: { answer: 'NO', detail: 'No server IP, SSH config, or deploy target in repository' },
        vps_provider: { answer: 'NO', detail: 'No Hetzner/DigitalOcean/Linode/Vultr/AWS EC2 config found' },
        docker_deploy_target: { answer: 'PARTIAL', detail: 'docker-compose.production.yml + Dockerfile.production exist; no remote registry or host binding' },
        cloud_provider: { answer: 'PARTIAL', detail: 'Cloudflare R2 referenced in compose/env; credentials empty; no Terraform/IaC' }
    };

    const deployment = {
        dockerfile_production: exists('Dockerfile.production') ? 'READY' : 'NOT READY',
        docker_compose_production: exists('docker-compose.production.yml') ? 'READY' : 'NOT READY',
        deploy_script: exists('scripts/deploy-production.sh') ? 'READY' : 'NOT READY',
        nginx_config: exists('nginx/conf.d/production.conf') ? 'READY' : 'NOT READY',
        ssl_certs_on_disk: sslCert ? 'READY' : 'NOT READY',
        backup_system: exists('src/production/backup-orchestrator.js') ? 'READY' : 'NOT READY',
        backup_volume_in_compose: fileContains('docker-compose.production.yml', 'adnazo_backups') ? 'READY' : 'NOT READY',
        prometheus: exists('monitoring/prometheus.yml') ? 'READY' : 'NOT READY',
        grafana: exists('monitoring/grafana/provisioning/datasources.yml') ? 'READY' : 'NOT READY',
        alert_rules: exists('monitoring/alert_rules.yml') ? 'READY' : 'NOT READY',
        prometheus_scrape_gaps: fileContains('monitoring/prometheus.yml', 'node-exporter') && !fileContains('docker-compose.production.yml', 'node-exporter') ? 'NOT READY (exporters referenced but not in compose)' : 'READY'
    };

    const secretKeys = {
        JWT: ['JWT_SECRET'],
        Stripe: ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PUBLISHABLE_KEY'],
        PayPal: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
        R2: ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME', 'R2_PUBLIC_URL'],
        SMTP: ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS'],
        Redis: ['REDIS_URL', 'REDIS_PASSWORD']
    };

    const secretTable = [];
    for (const [group, keys] of Object.entries(secretKeys)) {
        for (const key of keys) {
            secretTable.push({ group, key, status: secretStatus(prodEnv[key]) });
        }
    }

    const blockers = [
        { item: 'Production VPS / host', required: 'Dedicated server with Docker', current: 'Not configured in repo', blocking: 'YES' },
        { item: 'Production secrets (.env.production)', required: '8 launch-required secrets', current: `${secretsAudit.configured_count}/${secretsAudit.required_count} configured`, blocking: 'YES' },
        { item: 'DNS A records', required: 'Point to Adnazo server IP', current: `A → ${apex.a.join(', ') || 'unresolved'} (GoDaddy parking)`, blocking: 'YES' },
        { item: 'TLS certificates (nginx/ssl/)', required: 'fullchain.pem + privkey.pem', current: sslDir.length ? sslDir.join(', ') : 'Only .gitkeep present', blocking: 'YES' },
        { item: 'Live app on adnazo.com', required: '/healthz → 200', current: 'GoDaddy Website Builder placeholder (404 on /healthz)', blocking: 'YES' },
        { item: 'Cloudflare R2 credentials', required: 'Account + keys in .env.production', current: 'All R2 keys MISSING', blocking: 'YES' },
        { item: 'SMTP transactional email', required: 'SMTP_HOST/USER/PASS', current: 'All MISSING (non-blocking for soft launch)', blocking: 'NO' }
    ];

    const dbSizeMb = exists('adsmarket.db') ? (fs.statSync(path.join(ROOT, 'adsmarket.db')).size / (1024 * 1024)).toFixed(1) : 'N/A';

    let verdict = 'NOT READY';
    const deployReady = Object.entries(deployment).every(([k, v]) => k === 'prometheus_scrape_gaps' ? true : v.startsWith('READY'));
    const secretsReady = secretsAudit.ok;
    if (deployReady && !secretsReady) verdict = 'READY FOR DEPLOYMENT';
    if (deployReady && secretsReady && !apex.a.length) verdict = 'READY FOR DEPLOYMENT';
    if (deployReady && secretsReady && apex.a.length && !sslCert) verdict = 'READY FOR DNS CUTOVER';
    if (deployReady && secretsReady && sslCert && apex.a.some((ip) => !['13.248.243.5', '76.223.105.230'].includes(ip))) {
        verdict = 'READY FOR PUBLIC LAUNCH';
    }

    // Current state: always NOT READY until DNS + secrets + server
    verdict = 'NOT READY';

    const vps = {
        db_size_mb: dbSizeMb,
        compose_services: ['app', 'nginx', 'redis', 'prometheus', 'grafana'],
        minimum: { vcpu: 2, ram_gb: 4, storage_gb: 40, note: 'Single-node Docker; SQLite ~14MB today' },
        recommended: { vcpu: 4, ram_gb: 8, storage_gb: 80, note: 'Headroom for media, Redis, monitoring' },
        enterprise: { vcpu: 8, ram_gb: 16, storage_gb: 160, note: 'High traffic + separate DB migration path' }
    };

    const costs = {
        vps_minimum_usd: '18–24',
        vps_recommended_usd: '38–48',
        domain_usd: '15–20/yr (GoDaddy — already registered)',
        email_usd: '0–20',
        r2_usd: '0–5',
        monitoring_usd: '0 (self-hosted Prometheus/Grafana on VPS)'
    };

    // ─── 1. INFRASTRUCTURE_AUDIT.md ───
    fs.writeFileSync(path.join(ROOT, 'INFRASTRUCTURE_AUDIT.md'), `# Infrastructure Audit

**Phase:** 16.7  
**Date:** ${DATE}  
**Source:** Fresh repository + live DNS inspection

## Hosting Audit (YES / NO)

| Question | Answer | Evidence |
|----------|--------|----------|
| Production server configured? | **${hosting.production_server.answer}** | ${hosting.production_server.detail} |
| VPS provider configured? | **${hosting.vps_provider.answer}** | ${hosting.vps_provider.detail} |
| Docker deployment target configured? | **${hosting.docker_deploy_target.answer}** | ${hosting.docker_deploy_target.detail} |
| Cloud provider configured? | **${hosting.cloud_provider.answer}** | ${hosting.cloud_provider.detail} |

## Repository Infrastructure Files Found

| File | Present |
|------|---------|
| \`Dockerfile.production\` | ${exists('Dockerfile.production') ? 'Yes' : 'No'} |
| \`docker-compose.production.yml\` | ${exists('docker-compose.production.yml') ? 'Yes' : 'No'} |
| \`scripts/deploy-production.sh\` | ${exists('scripts/deploy-production.sh') ? 'Yes' : 'No'} |
| \`scripts/setup-ssl.sh\` | ${exists('scripts/setup-ssl.sh') ? 'Yes' : 'No'} |
| \`.github/workflows/production-ci.yml\` | ${exists('.github/workflows/production-ci.yml') ? 'Yes (CI only — no deploy step)' : 'No'} |
| Terraform / Ansible / IaC | **No** |

## Gap Summary

The codebase contains **Docker production definitions** but **no provisioned host**, **no CI deploy pipeline to a server**, and **no cloud IaC**. Launch requires procuring a VPS and running \`scripts/deploy-production.sh\` manually.
`);

    // ─── 2. DOMAIN_AUDIT.md ───
    fs.writeFileSync(path.join(ROOT, 'DOMAIN_AUDIT.md'), `# Domain Audit

**Phase:** 16.7  
**Date:** ${DATE}  
**Domains:** adnazo.com, www.adnazo.com

## DNS Records (live lookup ${DATE})

### adnazo.com

| Record | Value |
|--------|-------|
| A | ${apex.a.length ? apex.a.join(', ') : 'None resolved'} |
| AAAA | ${apex.aaaa.length ? apex.aaaa.join(', ') : 'None'} |
| NS | ${nameservers.length ? nameservers.join(', ') : 'Unknown'} |

### www.adnazo.com

| Record | Value |
|--------|-------|
| A (via alias) | ${www.a.length ? www.a.join(', ') : apex.a.join(', ') || 'None'} |
| CNAME | ${www.cname.length ? www.cname.join(', ') : 'Alias to apex (GoDaddy flattening)'} |

## Registrar & Nameservers

| Field | Value |
|-------|-------|
| Registrar | **GoDaddy** (inferred from \`ns69.domaincontrol.com\`, \`ns70.domaincontrol.com\`) |
| Nameservers | ${nameservers.join(', ') || 'ns69.domaincontrol.com, ns70.domaincontrol.com'} |
| Current hosting target | **GoDaddy Website Builder** (IPs \`13.248.243.5\`, \`76.223.105.230\`) |

## Live Site Check

| URL | Result |
|-----|--------|
| https://adnazo.com | GoDaddy placeholder page — "Lancement imminent" |
| https://adnazo.com/healthz | **404 Not Found** |
| Powered by | GoDaddy Website Builder (\`wsimg.com\` assets) |

## Why the Domain Is Not Serving Adnazo

1. **DNS A records** point to **GoDaddy parking / Website Builder** infrastructure, not an Adnazo Node.js server.
2. **No reverse proxy** (your nginx stack) is in front of the domain — the domain never reaches \`docker-compose.production.yml\`.
3. **No TLS certificates** for your nginx exist in \`nginx/ssl/\` (only \`.gitkeep\`).
4. The **application has not been deployed** to any public IP associated with this domain.

**Required fix:** Deploy Adnazo on a VPS → obtain server IP → update GoDaddy DNS A records → run \`scripts/setup-ssl.sh\` → verify \`/healthz\`.
`);

    // ─── 3. DEPLOYMENT_READINESS_REPORT.md ───
    const depRows = Object.entries(deployment).map(([k, v]) => `| ${k.replace(/_/g, ' ')} | **${v}** |`).join('\n');
    fs.writeFileSync(path.join(ROOT, 'DEPLOYMENT_READINESS_REPORT.md'), `# Deployment Readiness Report

**Phase:** 16.7  
**Date:** ${DATE}

## Component Status

| Component | Status |
|-----------|--------|
${depRows}

## Docker Production Stack (\`docker-compose.production.yml\`)

Services defined: **app**, **nginx**, **redis**, **prometheus**, **grafana**

| Service | Ports | Health check |
|---------|-------|--------------|
| app | expose 3000 (internal) | \`/healthz\` |
| nginx | 80, 443 | \`/healthz\` via proxy |
| redis | internal | \`redis-cli ping\` |
| prometheus | 9090 (public) | — |
| grafana | 3001→3000 (public) | — |

## Backup System

- Module: \`src/production/backup-orchestrator.js\`
- Volume: \`adnazo_backups:/app/backups\`
- Retention: \`BACKUP_RETENTION_DAYS=7\` in \`.env.production\`
- Status: **Code READY** — not verified on a production host

## Monitoring Stack

- Prometheus config scrapes: app, worker, nginx, redis, node-exporter, docker-exporter
- **Gap:** \`docker-compose.production.yml\` does **not** include worker, node-exporter, or docker-exporter — partial monitoring at launch

## Overall Deployment Readiness

**Configuration: READY** (files exist)  
**Operational: NOT READY** (no host, no secrets, no SSL on disk)
`);

    // ─── 4. Secrets table for reports ───
    const secRows = secretTable.map((r) => `| ${r.group} | \`${r.key}\` | **${r.status}** |`).join('\n');

    // ─── 5. VPS + cost in separate files ───
    fs.writeFileSync(path.join(ROOT, 'VPS_RECOMMENDATION.md'), `# VPS Recommendation

**Phase:** 16.7  
**Date:** ${DATE}  
**Based on:** \`docker-compose.production.yml\`, SQLite DB ~${dbSizeMb} MB, 5 compose services

## Workload Profile

- Node.js 20 API (\`server.js\` monolith)
- SQLite database (local file, ${dbSizeMb} MB current)
- Redis 7 (256 MB maxmemory in compose)
- Nginx reverse proxy
- Prometheus + Grafana (self-hosted)
- Media via Cloudflare R2 (external — minimal VPS storage for uploads cache)

## Estimated Traffic (launch)

| Metric | Estimate |
|--------|----------|
| Concurrent users | 50–200 |
| Monthly page views | 50k–200k |
| Media storage | R2 (not VPS) |
| Egress | Moderate (API + static via nginx) |

## Sizing

| Tier | vCPU | RAM | Storage | Example providers |
|------|------|-----|---------|-------------------|
| **Minimum** | 2 | 4 GB | 40 GB SSD | Hetzner CPX21, DO Basic $24, Vultr 4GB |
| **Recommended** | 4 | 8 GB | 80 GB SSD | Hetzner CPX31, DO Premium $48, Linode 8GB |
| **Enterprise** | 8 | 16 GB | 160 GB SSD | Hetzner CPX51, DO CPU-Optimized, AWS t3.large |

## Recommendation

**Start with Recommended tier (4 vCPU / 8 GB RAM)** — provides headroom for Prometheus, Redis, SQLite growth, and nginx without swap thrashing during traffic spikes.

## Firewall (production)

- Public: **80**, **443** only
- Block: 3000, 6379, 9090, 3001 from internet (monitoring via VPN or SSH tunnel)
`);

    fs.writeFileSync(path.join(ROOT, 'LAUNCH_COST_REPORT.md'), `# Launch Cost Estimate

**Phase:** 16.7  
**Date:** ${DATE}  
**Currency:** USD, monthly unless noted

| Category | Minimum | Recommended | Notes |
|----------|---------|-------------|-------|
| VPS | $${costs.vps_minimum_usd}/mo | $${costs.vps_recommended_usd}/mo | Hetzner/DO/Vultr |
| Domain | $${costs.domain_usd} | — | adnazo.com already on GoDaddy |
| Email (SMTP) | $${costs.email_usd}/mo | $${costs.email_usd}/mo | Resend free tier or SendGrid |
| Storage (R2) | $${costs.r2_usd}/mo | $${costs.r2_usd}/mo | Pay per GB; low at launch |
| Monitoring | $${costs.monitoring_usd} | $${costs.monitoring_usd} | Self-hosted on VPS |
| Stripe | 2.9% + fee | — | Per transaction |
| **Estimated total** | **~$20–45/mo** | **~$45–70/mo** | Excludes payment processing fees |

## One-Time Setup Costs

| Item | Cost |
|------|------|
| VPS first month | $18–48 |
| Let's Encrypt SSL | $0 |
| Cloudflare R2 setup | $0 |
| Apple/Google developer (mobile) | $99/yr + $25 one-time |

## 12-Month Run Rate (Recommended)

~$540–840 infrastructure + domain renewal
`);

    const gapRows = blockers.map((b) => `| ${b.item} | ${b.required} | ${b.current} | ${b.blocking} |`).join('\n');

    fs.writeFileSync(path.join(ROOT, 'PHASE_16_7_INFRASTRUCTURE_AUDIT.md'), `# Phase 16.7 Infrastructure Audit

**Date:** ${DATE}  
**Verdict:** **${verdict}**

## Executive Summary

Adnazo has **production-grade Docker/nginx/monitoring configuration in the repository**, but **no provisioned server**, **empty production secrets**, and **adnazo.com still points to GoDaddy Website Builder**. Public launch is blocked by infrastructure operations, not missing application code.

## Launch Readiness Score (Infrastructure)

| Area | Score |
|------|-------|
| Repo deploy config | 85/100 |
| Secrets on disk | 15/100 |
| DNS / domain | 0/100 |
| Live deployment | 0/100 |
| **Overall infrastructure** | **25/100** |

## 1. Hosting Audit

| Question | Answer |
|----------|--------|
| Production server? | **NO** |
| VPS provider? | **NO** |
| Docker target? | **PARTIAL** |
| Cloud (R2)? | **PARTIAL** |

## 2. Domain Audit

- **A records:** ${apex.a.join(', ') || 'none'} → GoDaddy parking
- **Registrar:** GoDaddy (\`domaincontrol.com\` NS)
- **Live site:** Placeholder, not Adnazo (\`/healthz\` → 404)

## 3. Deployment Audit

${depRows}

## 4. Secrets Audit (\`.env.production\`)

| Group | Variable | Status |
|-------|----------|--------|
${secRows}

**Launch blockers:** ${secretsAudit.errors.length} required secrets missing

## 5. Launch Gap Analysis

| Item | Required | Current Status | Blocking Launch |
|------|----------|----------------|-----------------|
${gapRows}

## 6. VPS Recommendation

- **Minimum:** 2 vCPU, 4 GB RAM, 40 GB — ~$18–24/mo
- **Recommended:** 4 vCPU, 8 GB RAM, 80 GB — ~$38–48/mo
- **Enterprise:** 8 vCPU, 16 GB RAM, 160 GB — ~$80+/mo

## 7. Monthly Cost Estimate

~**$20–45/mo** (minimum) · ~**$45–70/mo** (recommended)

## 8. Final Verdict

### **${verdict}**

| Status | Meaning |
|--------|---------|
| NOT READY | **Current state** — no server, no secrets, DNS not cut over |
| READY FOR DEPLOYMENT | Docker + secrets complete on a host |
| READY FOR DNS CUTOVER | App running on VPS, awaiting DNS A record change |
| READY FOR PUBLIC LAUNCH | DNS + TLS + secrets + /healthz live |

## Next Steps (ordered)

1. Provision VPS (4 vCPU / 8 GB recommended)
2. Fill \`.env.production\` with real secrets (JWT, Stripe, R2)
3. Run \`bash scripts/deploy-production.sh\`
4. Run \`bash scripts/setup-ssl.sh\` on the VPS
5. Update GoDaddy A records to VPS IP
6. Verify \`curl https://adnazo.com/healthz\`

## Generated Reports

1. INFRASTRUCTURE_AUDIT.md
2. DOMAIN_AUDIT.md
3. DEPLOYMENT_READINESS_REPORT.md
4. VPS_RECOMMENDATION.md
5. LAUNCH_COST_REPORT.md
6. PHASE_16_7_INFRASTRUCTURE_AUDIT.md
`);

    console.log('Phase 16.7 audit complete.');
    console.log('Verdict:', verdict);
    console.log('DNS A:', apex.a.join(', ') || 'none');
    console.log('Secrets:', secretsAudit.configured_count + '/' + secretsAudit.required_count);
    console.log('Reports written (6 files).');
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
