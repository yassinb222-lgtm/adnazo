# PHASE 9.4 — Enterprise Domain Audit

**Status:** AUDIT ONLY — No code, route, database, migration, or schema changes made.
**Date:** 2026-08-10
**Scope:** Determine Enterprise extraction readiness, duplication, dependencies, security risks, and optimal extraction strategy.

---

## 1. ROUTE INVENTORY (Enterprise routes in server.js)

| Method | Path | Middleware | Service Owner | Type |
|--------|------|-----------|---------------|------|
| POST | `/api/crm/customers` | auth | erp-service | Enterprise CRM |
| GET | `/api/crm/customers` | auth | erp-service | Enterprise CRM |
| POST | `/api/crm/leads` | auth | erp-service | Enterprise CRM |
| GET | `/api/crm/leads` | auth | erp-service | Enterprise CRM |
| POST | `/api/support/tickets` | auth | erp-service | Enterprise Support |
| GET | `/api/support/tickets` | auth | erp-service | Enterprise Support |
| POST | `/api/hr/employees` | auth | erp-service | Enterprise HR |
| GET | `/api/hr/employees` | auth | erp-service | Enterprise HR |
| POST | `/api/tasks` | auth + admin | erp-service | Enterprise Tasks |
| GET | `/api/tasks` | auth | erp-service | Enterprise Tasks |
| GET | `/api/taxes` | - | global-expansion-service | Enterprise Global |
| GET | `/api/regions` | - | global-expansion-service | Enterprise Global |
| GET | `/api/admin/global` | auth + admin | global-expansion-service | Enterprise Global |
| GET | `/api/erp/dashboard` | auth + admin | erp-service | Enterprise Dashboard |
| GET | `/api/admin/finance` | auth + admin | enterprise-payment-service | Enterprise Finance (extracted to payment) |
| GET | `/api/vendor/payout` | auth + admin | enterprise-payment-service | Enterprise Payout (extracted) |
| POST | `/api/recurring-billing` | auth | enterprise-payment-service | Enterprise Billing (extracted) |
| GET | `/api/admin/marketplace` | auth + admin | marketplace-service | Enterprise Commerce |

**Total: ~18 enterprise routes in server.js (14 remaining after payment extraction).**

## 2. SERVICE INVENTORY

| Service | File | Status | Notes |
|---------|------|--------|-------|
| enterprise-payment-service | enterprise-payment-service.js | **ACTIVE** (extracted to payment module) | Canonical payment owner |
| erp-service | erp-service.js | **ACTIVE** | CRM/HR/Tasks/Support |
| global-expansion-service | global-expansion-service.js | **ACTIVE** | Countries/Cities/Currencies/Tax |
| business-platform | business-platform.js | **ACTIVE** | Business platform |
| monetization-engine | monetization-engine.js | **ACTIVE** | Monetization |
| company-profile-api | company-profile-api.js | **ACTIVE** | Company profiles |

**No deprecated/duplicate/dead enterprise services identified.**

## 3. DATABASE INVENTORY

| Table | Purpose | Status |
|-------|---------|--------|
| crm_customers | CRM customers | **ACTIVE** |
| crm_leads | CRM leads | **ACTIVE** |
| support_tickets | Support tickets | **ACTIVE** |
| employees | HR employees | **ACTIVE** |
| attendance | HR attendance | **PARTIALLY_USED** |
| payroll | HR payroll | **PARTIALLY_USED** |
| tasks | Tasks | **ACTIVE** |
| company_calendar | Calendar | **PARTIALLY_USED** |
| countries | Global countries | **ACTIVE** |
| cities | Global cities | **ACTIVE** |
| currencies | Global currencies | **ACTIVE** |
| tax_rules | Tax rules | **PARTIALLY_USED** |
| privacy_consents | Privacy consents | **UNUSED** |

## 4. DEPENDENCY GRAPH

```
Enterprise ←→ Payments (HIGH) — enterprise-payment-service
Enterprise ←→ Subscriptions (MEDIUM) — billing
Enterprise ←→ Verification (MEDIUM) — company verification
Enterprise ←→ Trust (MEDIUM) — company reputation
Enterprise ←→ Ads (MEDIUM) — enterprise ad campaigns
Enterprise ←→ Brands (MEDIUM) — company brands
Enterprise ←→ Marketplace (HIGH) — vendor stores, orders
```

**Coupling: Enterprise ↔ Payments = HIGH, Enterprise ↔ Marketplace = HIGH, others MEDIUM.**

## 5. DUPLICATE LOGIC AUDIT

| Duplicate | Location 1 | Location 2 | Impact |
|-----------|-----------|-----------|--------|
| `/api/admin/finance` | server.js (SQL) | payment module (service) | **RESOLVED** (extracted) |
| `/api/vendor/payout` | server.js | payment module | **RESOLVED** (extracted) |
| `/api/recurring-billing` | server.js | payment module | **RESOLVED** (extracted) |
| Company profile | company-profile-api.js | advertisers table | **MEDIUM** (advertiser vs company) |

## 6. SECURITY AUDIT

| Issue | Risk |
|-------|------|
| `/api/taxes`, `/api/regions` — public (no auth) | **LOW** (read-only reference data) |
| `/api/crm/customers` GET — any auth user can view all customers | **MEDIUM** |
| `/api/crm/leads` GET — any auth user can view all leads | **MEDIUM** |
| `/api/hr/employees` GET — any auth user can view all employees | **MEDIUM** |
| `/api/support/tickets` GET — any auth user can view all tickets | **MEDIUM** |
| `/api/tasks` POST — admin only | LOW |
| `/api/erp/dashboard` — admin only | LOW |
| Enterprise privilege escalation (no org scoping) | **HIGH** — no organization/tenant concept |

## 7. EXTRACTION READINESS

| Subsystem | Status | Blocker |
|-----------|--------|---------|
| Enterprise Accounts | **PARTIALLY READY** | No org/tenant concept |
| Enterprise Billing | **READY** — already extracted to payment | None |
| Enterprise Dashboard | **READY** | None |
| Enterprise Analytics | **PARTIALLY READY** | No dedicated analytics service |
| Enterprise Teams | **BLOCKED** | No team/role model |
| Enterprise Permissions | **BLOCKED** | No permission system |
| Enterprise Verification | **PARTIALLY READY** | Company verification exists (advertisers) |

## 8. EXTRACTION ESTIMATE

| Metric | Estimate |
|--------|----------|
| Routes | ~14 enterprise routes |
| Services | 2 (erp-service, global-expansion-service) |
| Tables | ~13 enterprise tables |
| Lines removable from server.js | ~500 |
| **Estimated server.js reduction** | **4,787 → ~4,287** |

## 9. PROPOSED MODULE STRUCTURE

```
src/modules/enterprise/
├── enterprise-account-routes.js    (accounts, orgs)
├── enterprise-billing-routes.js    (billing — already in payment)
├── enterprise-dashboard-routes.js  (dashboard, erp/dashboard)
├── enterprise-analytics-routes.js  (analytics)
├── enterprise-team-routes.js       (teams, members)
├── enterprise-permission-routes.js (permissions, roles)
├── enterprise-verification-routes.js (company verification)
├── enterprise-helpers.js           (shared enterprise logic)
```

## 10. EXTRACTION ORDER

1. **Enterprise Helpers** — shared logic
2. **Enterprise Dashboard** — `/api/erp/dashboard`
3. **Enterprise Analytics** — financial/ERP analytics
4. **Enterprise CRM** — `/api/crm/*` (customers, leads)
5. **Enterprise HR** — `/api/hr/*`, `/api/tasks`
6. **Enterprise Support** — `/api/support/*`
7. **Enterprise Global** — `/api/taxes`, `/api/regions`, `/api/admin/global`
8. **Enterprise Accounts/Verification** — last (blocked by org concept)

## 11. RISK ASSESSMENT

| Risk | Severity |
|------|----------|
| No organization/tenant concept (privilege escalation) | **HIGH** |
| CRM/HR data accessible to all auth users | **MEDIUM** |
| No team/permission model | **HIGH** |
| Company profile vs advertiser duplication | **MEDIUM** |
| privacy_consents table unused | **LOW** |

## 12. FINAL VERDICT

| Metric | Score |
|--------|-------|
| **Enterprise Health** | **65/100** |
| **Extraction Readiness** | **70/100** |
| **Security** | **55/100** |
| **Maintainability** | **60/100** |

### Final Status: **CONDITIONAL GO**

**Conditions before full extraction:**
1. Add organization/tenant scoping (or defer Accounts/Teams/Permissions)
2. Add ownership/role checks to CRM/HR/Support GET routes
3. Resolve company profile vs advertiser duplication
4. Extract Dashboard, CRM, HR, Support, Global first (safe)

**Recommended: Extract Dashboard, CRM, HR, Support, Global in Phase 9.5. Defer Accounts/Teams/Permissions until org model is designed.**

---

*End of Phase 9.4 — Enterprise Domain Audit. No code, route, database, migration, schema, payment, verification, AI, marketplace, or featured-ads changes were made.*