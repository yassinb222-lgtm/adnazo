# Discovery Compliance Report
## Adnazo Discovery MVP — Phase 17.1

**Status:** Implemented
**Policy:** Legal data sources only. NO scraping. NO global-scale indexing.

---

## 1. Summary

The Discovery MVP enforces a **legal-source allow-list** at the data-ingestion
boundary. Only these sources are indexable:

| Source key | Display name | Kind | API key required | Rate limit |
|-----------|--------------|------|------------------|-----------|
| `adnazo` | Adnazo Marketplace | marketplace | No | — |
| `adnazo_store` | Adnazo Stores | marketplace | No | — |
| `meta` | Meta Ad Library | social | Yes | 60/min |
| `google` | Google Ads Transparency | search | Yes | 30/min |

Any other source (e.g., raw social-feed `tiktok` ingestion not backed by an ad
library, or arbitrary scraping) is **rejected** by both `validateSource` and
`assertLegalSource`.

---

## 2. Enforcement Points

Compliance is enforced in `src/compliance/discovery-compliance.js`, invoked from
`src/discovery/ad-index-service.js` (`upsert()`):

1. **`assertLegalSource(sourceKey)`** — hard-throws for non-allow-listed sources.
2. **`validateSource(sourceKey, doc)`** — returns a validity verdict + reasons.
3. **`applyPlatformRestrictions(doc, sourceKey)`** — sanitizes the document.
4. **`validateApiLimits(sourceKey, requestedPerMin)`** — caps connector rates.
5. **`filterCompliantAds(sourceKey, docs)`** — batch partition of accepted vs rejected.

---

## 3. Attribution Requirement

Social/search sources (`meta`, `google`) must carry attribution. A document is
considered attributed if it has **any** of:

- `attribution`
- `source_url`
- `advertiser_name`

`applyPlatformRestrictions` backfills `attribution` from `advertiser_name` (or the
platform name) when required and missing, so compliant docs never ship un-attributed.

---

## 4. Credential & Artifact Sanitization

The sanitizer strips the following from any document before persistence:

- `api_key`
- `access_token`
- `scraped_from`

This prevents accidental leakage of connector secrets or evidence of non-compliant
acquisition.

---

## 5. Platform Restrictions

The rule model supports per-source `restricted_countries` (currently empty for all
MVP sources). When a source lists restricted countries and a document's `country`
matches, `validateSource` rejects it. This is the extension point for
jurisdiction-specific legal limits in later phases.

---

## 6. API Limits

- `meta`: capped at **60 req/min**.
- `google`: capped at **30 req/min**.
- `adnazo` / `adnazo_store`: uncapped (first-party).

`validateApiLimits(sourceKey, requestedPerMin)` clamps any requested rate above the
platform cap and rejects negative/invalid values. Actual connector throttling is
expected to consume this metadata (out of MVP scope since connectors are not yet
implemented).

---

## 7. What the MVP Does NOT Do

- **Does not scrape** Facebook/Instagram/TikTok/Google feeds, UIs, or ad-delivery
  surfaces.
- **Does not rehost full-resolution creatives.** The index stores `media_url`
  (reference) and `destination_url`; attribution/thumbnail policy is left to the
  connector/media phase.
- **Does not ingest a source not in the allow-list.**

---

## 8. Risk Status

| Risk | Assessment | Mitigation in MVP |
|------|-----------|-------------------|
| Platform ToS violation | Low (MVP) | Allow-list + no scraping guardrail |
| Unattributed third-party content | Low (MVP) | Mandatory attribution for social/search |
| Secret leakage in index | Low | Credential stripping |
| Over-collection at scale | N/A (MVP bounded) | Deferred to global-scale phases |

This MVP is deliberately scoped to first-party + clearly-compliant ad-library
metadata; full legal review of connectors remains a prerequisite before any
real Meta/Google/TikTok API integration is added.

---

*Part of the Phase 17.1 Discovery MVP. Not legal advice.*