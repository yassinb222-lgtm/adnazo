# Featured Listings Report (Phase 15.1)

## Listing Types

| Type | Boost Score | Description |
|------|-------------|-------------|
| featured | 2.0 | Standard featured placement |
| sponsored | 3.0 | Highest visibility |
| premium | 2.5 | Premium ranking |
| boosted | 1.5 | Light visibility boost |

## Features

- Plan-based slot limits (Starter: 1, Professional: 3, Business: 10, Enterprise: unlimited)
- Expiration via `expires_at` (default 7 days)
- Premium ranking sorts ads by cumulative boost score
- Deactivation by store owner

## API

- `POST /api/stores/:id/featured` — Create featured listing (JWT)
- `GET /api/featured` — List active featured listings

## Analytics

Featured purchases tracked as `featured_purchase` events.
