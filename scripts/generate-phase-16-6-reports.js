/**
 * Generate Phase 16.6 Public Launch Certification reports.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');

function icon(ok) {
    return ok ? '✅' : '❌';
}

function generateAll(r) {
    const date = new Date().toISOString().slice(0, 10);
    const c = r.certification;

    fs.writeFileSync(path.join(ROOT, 'DNS_VALIDATION_REPORT.md'), `# DNS Validation Report

**Phase:** 16.6  
**Date:** ${date}  
**Domain:** ${r.dns.domain}  
**Status:** ${r.dns.passed ? 'PASSED' : 'FAILED'}

## Record Summary

| Host | A Records | AAAA Records | CNAME | Resolved |
|------|-----------|--------------|-------|----------|
| ${r.dns.apex.host} | ${(r.dns.apex.a || []).join(', ') || '—'} | ${(r.dns.apex.aaaa || []).join(', ') || '—'} | ${r.dns.apex.cname || '—'} | ${icon(r.dns.apex.resolved)} |
| ${r.dns.www.host} | ${(r.dns.www.a || []).join(', ') || '—'} | ${(r.dns.www.aaaa || []).join(', ') || '—'} | ${r.dns.www.cname || '—'} | ${icon(r.dns.www.resolved)} |

## Propagation

| Check | Result |
|-------|--------|
| Apex resolved | ${icon(r.dns.propagation.apex_resolved)} |
| WWW resolved | ${icon(r.dns.propagation.www_resolved)} |
| Apex/WWW same IP | ${icon(r.dns.propagation.same_ip)} |
| /healthz on live domain | ${r.dns.healthz_status} |
| Placeholder page detected | ${icon(!r.dns.placeholder_detected)} ${r.dns.placeholder_detected ? 'Yes — GoDaddy/registrar placeholder' : 'No'} |
| Application deployed | ${icon(r.dns.app_deployed)} |

${r.dns.placeholder_detected ? `
### Required DNS Actions
1. Set **A record** for \`adnazo.com\` → production server IP
2. Set **A or CNAME** for \`www.adnazo.com\` → same target
3. Optional **AAAA** for IPv6
4. Verify: \`curl https://adnazo.com/healthz\` returns \`{"status":"ok"}\`
` : ''}
`);

    const secretRows = Object.entries(r.secrets.variables || {})
        .map(([k, v]) => `| ${k} | ${v.required ? 'Yes' : 'No'} | ${icon(v.configured)} | ${v.masked} |`)
        .join('\n');

    fs.writeFileSync(path.join(ROOT, 'PUBLIC_LAUNCH_CERTIFICATION.md'), `# Public Launch Certification

**Phase:** 16.6  
**Date:** ${date}  
**Launch Readiness Score:** ${c.launch_readiness_score}/100  
**Certification Status:** **${c.status}**

## Section Results

| Area | Passed |
|------|--------|
| DNS | ${icon(r.dns.passed)} |
| Production Secrets | ${icon(r.secrets.passed)} |
| SSL/TLS | ${icon(r.ssl.passed)} |
| Nginx | ${icon(r.nginx.passed)} |
| Storage | ${icon(r.storage.passed)} |
| Payments | ${icon(r.payments.passed)} |
| Monitoring | ${icon(r.monitoring.passed)} |
| Smoke Test | ${icon(r.smoke.passed)} |
| Security | ${icon(r.security.passed)} |

## Remaining Critical (${c.remaining_critical.length})

${c.remaining_critical.length ? c.remaining_critical.map((x) => `- ${x}`).join('\n') : '- None'}

## Remaining High (${c.remaining_high.length})

${c.remaining_high.length ? c.remaining_high.map((x) => `- ${x}`).join('\n') : '- None'}

## GO / NO-GO

**${c.status}** — Tier completion ${c.tier_completion_pct}%
`);

    fs.writeFileSync(path.join(ROOT, 'SSL_VALIDATION_REPORT.md'), `# SSL Validation Report

**Date:** ${date}  
**Status:** ${r.ssl.passed ? 'PASSED' : 'FAILED'}

| Check | Result |
|-------|--------|
| HTTPS enabled | ${icon(r.ssl.https_enabled)} |
| TLS 1.2+ | ${icon(r.ssl.tls_12_plus)} (${r.ssl.tls_protocol || 'N/A'}) |
| HTTP → HTTPS redirect | ${icon(r.ssl.http_to_https_redirect)} |
| HSTS enabled | ${icon(r.ssl.hsts_enabled)} |
| Certificate valid | ${icon(r.ssl.certificate?.ok && !r.ssl.certificate?.expired)} |
| Expiry monitoring | ${icon(r.ssl.cert_expiry_monitoring)} |

**Certificate:** ${r.ssl.certificate?.subject || 'N/A'}  
**Issuer:** ${r.ssl.certificate?.issuer || 'N/A'}  
**Valid to:** ${r.ssl.certificate?.valid_to || 'N/A'}  
**Days until expiry:** ${r.ssl.certificate?.days_until_expiry ?? 'N/A'}  
**HSTS:** ${r.ssl.hsts_header || 'Not set on live domain'}
`);

    fs.writeFileSync(path.join(ROOT, 'PAYMENT_VALIDATION_REPORT.md'), `# Payment Validation Report

**Date:** ${date}  
**Status:** ${r.payments.passed ? 'PASSED' : 'FAILED'}

| Check | Result |
|-------|--------|
| Stripe configured | ${icon(r.payments.stripe_configured)} |
| Webhook route mounted | ${icon(r.payments.webhook_route_mounted)} |
| Webhook signature validation | ${icon(r.payments.webhook_signature_valid)} |
| Unsigned webhook rejected | ${icon(r.payments.webhook_rejects_unsigned)} |
| Sandbox payment create | ${icon(r.payments.sandbox_payment.passed)} (${r.payments.sandbox_payment.status}) |
| Refund route registered | ${icon(r.payments.refund_route.passed)} |

Webhook endpoints:
- \`POST /api/payments/webhook/stripe\`
- \`POST /api/payments/webhook/paypal\`
- \`POST /api/payments/webhook/cmi\`
- \`GET /api/payments/webhook/health\`
`);

    fs.writeFileSync(path.join(ROOT, 'STORAGE_VALIDATION_REPORT.md'), `# Storage Validation Report

**Date:** ${date}  
**Provider:** ${r.storage.provider}  
**Status:** ${r.storage.passed ? 'PASSED' : 'FAILED'}

| Check | Result |
|-------|--------|
| Config valid | ${icon(r.storage.config?.ok)} |
| Upload probe | ${icon(r.storage.probe?.upload_ok)} |
| Download probe | ${icon(r.storage.probe?.download_ok)} |
| Delete probe | ${icon(r.storage.probe?.delete_ok)} |
| Signed URL | ${icon(r.storage.probe?.signed_url_ok)} |

${r.storage.config?.errors?.length ? `**Errors:** ${r.storage.config.errors.join('; ')}` : ''}
`);

    fs.writeFileSync(path.join(ROOT, 'PRODUCTION_SECURITY_REPORT.md'), `# Production Security Report

**Date:** ${date}  
**OWASP Score:** ${r.security.security_score}/100  
**Status:** ${r.security.passed ? 'PASSED' : 'FAILED'}

| Control | Result |
|---------|--------|
| CSP | ${icon(r.security.csp)} |
| CSRF review | ${icon(r.security.csrf_review)} |
| XSS protection | ${icon(r.security.xss_protection)} |
| App rate limits | ${icon(r.security.rate_limits?.app)} |
| Nginx rate limits | ${icon(r.security.rate_limits?.nginx)} |

## Secrets Exposure Probe

${(r.security.secrets_exposure || []).map((e) => `- \`${e.path}\` → ${e.status} ${e.blocked ? '(blocked)' : '(EXPOSED)'}`).join('\n')}

${r.security.open_ports_note}
`);

    fs.writeFileSync(path.join(ROOT, 'FINAL_GO_LIVE_REPORT.md'), `# Final GO-LIVE Report

**Date:** ${date}  
**Score:** ${c.launch_readiness_score}/100  
**Status:** **${c.status}**

## Decision Matrix

| Criterion | Required for CERTIFIED | Actual |
|-----------|------------------------|--------|
| DNS serving app | Yes | ${icon(r.dns.app_deployed)} |
| Secrets injected | Yes | ${icon(r.secrets.passed)} |
| SSL + HSTS | Yes | ${icon(r.ssl.passed)} |
| App stack smoke test | Yes | ${icon(r.smoke.passed)} |
| Payments webhooks | Yes | ${icon(r.payments.passed)} |
| Monitoring | Yes | ${icon(r.monitoring.passed)} |

## Blockers

${c.blockers.length ? c.blockers.map((b) => `- ${b}`).join('\n') : '- None — ready for public launch'}

## Recommendation

${c.status === 'PUBLIC LAUNCH CERTIFIED'
    ? 'Proceed with public launch. Run post-launch monitoring for 24h.'
    : c.status === 'CONDITIONAL GO'
        ? 'Application stack is ready. Complete DNS cutover and inject production secrets before public launch.'
        : 'Do not launch. Resolve blockers above.'}
`);

    fs.writeFileSync(path.join(ROOT, 'PHASE_16_6_PUBLIC_LAUNCH_REPORT.md'), `# Phase 16.6 Public Launch Report

**Date:** ${date}  
**Verified at:** ${r.verified_at}  
**API base (local):** ${r.api_base}  
**Live domain:** ${r.domain_url}

## Executive Summary

| Metric | Value |
|--------|-------|
| Launch Readiness Score | **${c.launch_readiness_score}/100** |
| Certification Status | **${c.status}** |
| Phase 16.6 Completion | ${c.tier_completion_pct}% |
| Remaining Critical | ${c.remaining_critical.length} |
| Remaining High | ${c.remaining_high.length} |

## Task Results

1. DNS Validation — ${icon(r.dns.passed)}
2. Production Secrets Audit — ${icon(r.secrets.passed)} (${r.secrets.configured_count}/${r.secrets.required_count} required)
3. SSL/TLS Certification — ${icon(r.ssl.passed)}
4. Nginx Production Verification — ${icon(r.nginx.passed)}
5. Storage Verification — ${icon(r.storage.passed)}
6. Payment Verification — ${icon(r.payments.passed)}
7. Monitoring Verification — ${icon(r.monitoring.passed)}
8. Launch Smoke Test — ${icon(r.smoke.passed)} (${r.smoke.passed_count}/${r.smoke.total} pages)
9. Production Security Audit — ${icon(r.security.passed)}
10. Final Certification — ${icon(c.certified)}

## Secrets Audit

| Variable | Required | Configured |
|----------|----------|------------|
${secretRows}

## Generated Reports

- PUBLIC_LAUNCH_CERTIFICATION.md
- DNS_VALIDATION_REPORT.md
- SSL_VALIDATION_REPORT.md
- PAYMENT_VALIDATION_REPORT.md
- STORAGE_VALIDATION_REPORT.md
- PRODUCTION_SECURITY_REPORT.md
- FINAL_GO_LIVE_REPORT.md
`);

    console.log('Generated Phase 16.6 reports (8 files).');
}

module.exports = { generateAll };
