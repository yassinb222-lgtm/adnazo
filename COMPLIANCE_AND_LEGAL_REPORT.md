# Adnazo Ad Discovery Engine
## COMPLIANCE_AND_LEGAL_REPORT

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** ANALYSIS ONLY — NOT LEGAL ADVICE

> This report is an engineering-informed assessment of the legal/compliance landscape for indexing cross-platform advertisements. It is **not** a substitute for qualified legal counsel. Regulatory terms and platform policies change; verify before acting.

---

## 1. Purpose

Analyze legal constraints for the proposed engine, specifically around:

- Meta Ad Library
- Google Ads Transparency Center
- TikTok Ad Library / Commercial Content Library

Define what can and cannot legally be indexed, and the compliance requirements.

---

## 2. The First Principle: Ad Libraries vs. Scraping

The single most consequential architectural decision is **where the data comes from**.

| Method | Legal posture | Feasibility |
|--------|---------------|-------------|
| **Official ad-library APIs / transparency centers** | Generally intended for transparency access; the most defensible path | Structured, but rate-limited and geographically/identity-gated |
| **Licensed/partnered data** | Contractual, defensible | Negotiated, reliable |
| **User-submitted ads** (User saw it and uploads/shares) | Low risk if rights-cleared and with consent | Complementary, not a complete catalog |
| **Web/API scraping of social platforms** | **High risk** — likely violates ToS, may breach copyright and anti-circumvention | Technically fragile, legally dangerous |

**Recommendation:** Build **only** on ad-library APIs, licensed data, and authorized submissions. Do not scrape Facebook/Instagram/TikTok/Google properties (including their feeds and ad delivery surfaces).

---

## 3. Per-Platform Assessment

### 3.1 Meta Ad Library (Facebook + Instagram)

- **What it is:** A transparency repository of ads (active and, for some categories, historical) run on Meta products.
- **API:** Meta provides an Ad Library API with **approved access** and **rate limits**. Access is for transparency/research purposes; it is not a general-purpose redistribution channel.
- **Coverage:** Political/social-issue ads have broader requirements; commercial ads vary by region and category.

**Can legally be indexed (subject to access terms):**
- Metadata returned by the Ad Library API for ads in countries the API covers.
- The advertiser, ad creative copy, and where the platform exposes it, run dates, and region(s).

**Cannot/should not be indexed:**
- Ads not exposed by the API for a given country/category.
- Creative assets rehosted in a way that violates Meta's terms or the advertiser's IP without authorization.

**Compliance requirements:**
- Obtain and maintain Ad Library API access and abide by its purpose limitations.
- Respect rate limits and data-use restrictions.
- Do not misrepresent as Meta-affiliated.
- Attribute the source clearly.

### 3.2 Google Ads Transparency Center

- **What it is:** A UI (and limited data) that shows ads a "verified advertiser" has run.
- **Key limitation:** There is **no ubiquitous public API** for the Ads Transparency Center comparable to Meta's Ad Library API. Much access requires verified advertiser identity and is scoped to the advertiser's own account.

**Can legally be indexed:**
- Ad disclosures the advertiser itself authorizes/publishes.
- Data obtained through a compliant, licensed pathway.

**Cannot/should not be indexed:**
- Ads scraped from the Transparency Center UI or Google Search surfaces.
- Advertiser data accessed without authorization.

**Compliance requirements:**
- Do not scrape Google properties (ToS prohibits automated collection).
- Use only authorized/licensed data; keep advertiser-consent records where applicable.

### 3.3 TikTok Ad Library / Commercial Content Library

- **What it is:** TikTok provides an Ad Library / Commercial Content Library with varying API access and **regional coverage**.
- **Coverage:** Not all formats/regions/categories are exposed; commercial ad metadata availability is more limited than Meta's in many jurisdictions.

**Can legally be indexed:**
- Ads returned by the official Ad Library / Commercial Content Library APIs in covered regions.

**Cannot/should not be indexed:**
- Ads outside the API's coverage or obtained by scraping TikTok surfaces.

**Compliance requirements:**
- Adhere to TikTok's data-use terms and regional availability.
- Maintain attribution and takedown handling.

---

## 4. Cross-Cutting Legal Constraints

### 4.1 Copyright & Creative Rights

- Ad creatives (images/videos/copy) are **copyrighted works** owned by advertisers/agencies/creators.
- Rehosting creatives requires rights or a legal basis (e.g., fair use/dealing, citation, license).
- **Safer default:** store **metadata + thumbnails with attribution**, and link out to the ad on the platform where permitted; obtain rightsholder consent before rehosting full-resolution creatives.

### 4.2 Trademark & Brand Rights

- Brand names are trademarks; indexing/searching by brand is generally acceptable, but do not imply endorsement or affiliation.

### 4.3 Privacy & Data Protection

- **GDPR (EU) / Law 09-08 (Morocco) / other regimes** apply to personal data in ads and in user behavior (search/recovery history).
- Implement:
  - Purpose limitation (transparency/discovery, not profiling without basis).
  - Data minimization (do not collect unnecessary user data).
  - Retention schedules (how long ad metadata/creatives are kept).
  - Right to erasure / takedown.
  - Lawful basis and consent where required.
- If storing ad creatives that contain recognizable individuals, assess personal-data obligations.

### 4.4 Platform Terms of Service (ToS)

- Compliance is per-platform and **changes over time**.
- Automated collection must not violate ToS; use only official APIs.
- Ongoing legal review is required as terms evolve.

### 4.5 Advertising & Consumer Law

- Disclosure of source ("found via Meta Ad Library") and non-affiliation disclaimers.
- Avoid reproducing deceptive/illegal ads without context; filtering/moderation of indexed content may be required.

---

## 5. What Legally CAN vs. CANNOT Be Indexed (Summary)

| Data | Legally indexable? | Conditions |
|------|--------------------|------------|
| Ad metadata via official ad-library API | ✅ Yes | Authorized access; abide by purpose limits + rate limits |
| Ad metadata via licensed partner | ✅ Yes | Contract + attribution |
| User-submitted ad (with rights/consent) | ✅ Yes | Rights-cleared, consent, takedown path |
| Creative rehost (full-res) | ⚠️ Conditional | Rights/license; else thumbnail-with-attribution + link out |
| Ads scraped from social feeds/UIs | ❌ No | Likely ToS violation + copyright risk |
| Personal data in ads without basis | ⚠️ Conditional | Data-protection obligations apply |
| Ads outside platform coverage | ❌ No | No legitimate access |

---

## 6. Required Compliance Framework

To proceed, establish these before large-scale ingestion:

1. **Data-source registry** — record origin, license, access terms, and coverage per connector.
2. **Ad-library access authorization** — documented approvals + purpose statements.
3. **Attribution & disclaimer UI** — clear source attribution and non-affiliation notice.
4. **Takedown/erasure workflow** — event-driven tombstone that propagates to search, cache, vectors, object storage, and mobile, with SLA.
5. **Retention policy** — time-boxed retention aligned with platform terms + privacy law.
6. **Audit trail** — log ingest, access, takedown, and erasure (the platform already has `audit_logs`).
7. **Legal review cadence** — periodic re-review of Meta/Google/TikTok terms and regional law.
8. **No-scraping policy** — engineering guardrail enforced by connector design.

---

## 7. Risks

| Risk | Level | Mitigation |
|------|-------|-----------|
| Platform ToS violation | **Very High** | Ad-library-first; no scraping |
| Copyright infringement (rehosting creatives) | **High** | Thumbnail + attribution + link out; rights where needed |
| Data protection (GDPR/Law 09-08) | **High** | Minimization, retention, erasure, consent |
| Ad-library access revocation/rate limits | **Medium-High** | Split connectors, backpressure, cache, legal fallback to licensed data |
| Reputational (perceived as scraping) | **Medium** | Transparent sourcing + disclaimers |

**Legal Risk Score: 88 / 100 (Very High).** This is the single largest strategic risk and must be addressed before scaling.

---

## 8. Verdict

| Question | Answer |
|----------|--------|
| Can ads be indexed? | **Metadata via official ad libraries / licensed data / authorized submits — yes** |
| What must be avoided? | **Scraping social platforms and unauthorized rehosting of creatives** |
| Key requirements? | Authorized access, attribution, takedown/erasure, retention, audit, ongoing legal review |

**Compliance Readiness: Low. A legal framework and compliant connectors must be established before ingestion begins.**

---

*This document is part of the Phase 17.0 architecture audit package. It is not legal advice and introduces no code changes.*