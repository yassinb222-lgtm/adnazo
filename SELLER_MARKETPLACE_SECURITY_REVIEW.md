# Seller Marketplace Security Review (Phase 15.1)

## Authentication & Authorization

| Endpoint | Auth | Notes |
|----------|------|-------|
| POST /api/stores | JWT required | Owner set from token |
| PUT /api/stores/:id | JWT required | Owner-only update |
| POST /api/stores/:id/inventory | JWT required | Owner-only |
| GET /api/stores/:id/analytics | JWT required | Owner-only |
| POST /api/stores/:id/featured | JWT required | Owner-only |
| POST /api/seller/subscription | JWT required | Self-service only |
| GET /api/stores | Public | Active stores only |
| GET /api/stores/:id | Public | No sensitive data exposed |

## Access Controls

- Store updates validated against `owner_id`
- Featured listing creation/deactivation checks store ownership
- Category management restricted to store owner
- Free tier blocked from store creation at service layer

## Data Protection

- Soft deletes via `deleted_at` on all marketplace tables
- Inventory history preserves audit trail with actor_id
- No credentials or payment tokens stored in store tables

## Input Validation

- Slugs sanitized via `slugify()` (alphanumeric + hyphens)
- Quantity updates clamped to ≥ 0
- Invalid plan tiers rejected at subscription service

## Recommendations

1. Rate-limit store creation and featured purchase endpoints
2. Add CSRF protection for web storefront forms
3. Validate logo/banner URLs against allowlist in production
4. Enforce subscription payment confirmation before plan activation

## Risk Assessment

| Risk | Severity | Mitigation |
|------|----------|------------|
| Unauthorized store edit | Medium | Owner check enforced |
| Featured slot abuse | Low | Plan-based limits |
| Inventory tampering | Medium | JWT + owner check |
| Slug enumeration | Low | Public by design |

**Overall: PASS** — Core authorization controls implemented.
