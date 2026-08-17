# Advertisement Management Report

**Date:** 2026-08-09
**Project:** Adnazo
**Scope:** Complete Advertisement Management System — production-ready ad lifecycle, moderation, duplication, archiving, analytics, and dashboard.

---

## 1. Database Changes

### New migration: `migrations/advertisements_status_system.sql`

Adds the following columns to the `ads` table:
| Column | Type | Default | Purpose |
|--------|------|---------|---------|
| `status` | TEXT | `draft` | Current lifecycle status |
| `moderation_status` | TEXT | `pending` | Moderation review status |
| `rejection_reason` | TEXT | NULL | Reason for rejection (admin) |
| `approved_by` | INTEGER | NULL | Admin who approved |
| `approved_at` | DATETIME | NULL | Approval timestamp |
| `published_at` | DATETIME | NULL | Publication timestamp |
| `expires_at` | DATETIME | NULL | Expiry timestamp |
| `archived_at` | DATETIME | NULL | Archive timestamp |
| `updated_at` | DATETIME | NULL | Last update timestamp |

**Status values:** `draft`, `pending`, `approved`, `rejected`, `active`, `paused`, `archived`, `expired`

**Indexes added:** `idx_ads_status`, `idx_ads_moderation_status`, `idx_ads_advertiser_status`, `idx_ads_published_at`, `idx_ads_expires_at`

### New analytics table: `ad_statistics`
| Column | Type | Purpose |
|--------|------|---------|
| `id` | INTEGER PK | Primary key |
| `ad_id` | INTEGER FK | References ads |
| `views` | INTEGER | View count |
| `clicks` | INTEGER | Click count |
| `favorites` | INTEGER | Favorite count |
| `messages` | INTEGER | Message count |
| `shares` | INTEGER | Share count |
| `created_at` | DATETIME | Creation timestamp |

The schema is also applied **idempotently at runtime** in `advertisement-manager.js` (`ensureSchema()`), so no manual migration run is required.

---

## 2. API Routes Added

### Backend module: `advertisement-manager.js` (mounted at `/api`)

**Advertiser routes (`/api/my-ads`):**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/my-ads` | List current user's ads with status summary |
| GET | `/api/my-ads/:id` | Get one of user's ads + aggregated stats |
| POST | `/api/my-ads` | Create ad (draft, pending moderation) |
| PUT | `/api/my-ads/:id` | Update own ad (resubmits for review if rejected) |
| DELETE | `/api/my-ads/:id` | Delete own ad |
| POST | `/api/my-ads/:id/pause` | Pause ad |
| POST | `/api/my-ads/:id/activate` | Activate ad (requires approval) |
| POST | `/api/my-ads/:id/archive` | Archive ad |
| POST | `/api/my-ads/:id/duplicate` | Duplicate ad as draft |

**Admin moderation routes (`/api/admin/moderation`):**
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/moderation` | List all ads for moderation (filterable) |
| GET | `/api/admin/moderation/pending` | List pending/draft ads |
| POST | `/api/admin/moderation/:id/approve` | Approve ad (body: `{ "note": "..." }`) |
| POST | `/api/admin/moderation/:id/reject` | Reject ad (body: `{ "reason": "..." }` — required) |

---

## 3. Pages Added

| File | Description |
|------|-------------|
| `dashboard/my-ads.html` | **My Ads dashboard** at `/dashboard/my-ads` |

### Features
- **Views:** Grid view and Table view toggle
- **Filters:** All, Draft, Pending, Approved, Rejected, Active, Paused, Archived (with count cards)
- **Actions per ad:** Edit, Delete, Duplicate, Pause/Activate, Archive
- **Rejection workflow:** Rejected badge + reason panel + "Edit & Resubmit" button
- **Summary cards:** Total / Active / Pending / Rejected / Archived / Draft / Paused counts

---

## 4. Components Added

| Component | Location | Description |
|-----------|----------|-------------|
| `advertisement-manager.js` | Backend | Full ad lifecycle + moderation + analytics module |
| `dashboard/my-ads.html` | Frontend | Advertiser ad management dashboard |
| `migrations/advertisements_status_system.sql` | Migration | Status system + analytics table |
| `test/advertisement-management.test.js` | Tests | Ad lifecycle test suite |

---

## 5. Tests Added

**File:** `test/advertisement-management.test.js` (run with `node test/advertisement-management.test.js`)

| # | Test | Covered |
|---|------|---------|
| 1 | Create Ad | New ad is `draft` + `pending` |
| 2 | Edit Ad | Title updated |
| 3 | Pause Ad | Status → `paused` |
| 4 | Activate Ad | Requires `approved` moderation |
| 5 | Approve Ad (admin) | Status → `active`, `approved_by` recorded |
| 6 | Reject Ad (admin) | Status → `rejected`, reason stored |
| 7 | Duplicate Ad | New ad as `draft` with "(نسخة)" suffix |
| 8 | Archive Ad | Status → `archived` |
| 9 | Ad Statistics | views/clicks/favorites recorded in `ad_statistics` |
| 10 | Delete Ad | Ad + related stats removed |

---

## 6. Security

- **Ownership enforcement:** All `/api/my-ads` routes filter by `advertiser_id = req.user.id` — users can only edit/delete/pause/activate/archive their own ads.
- **Admin-only moderation:** `/api/admin/moderation/*` routes require admin role (`requireAdmin`).
- **Activation guard:** Ads cannot be activated unless `moderation_status === 'approved'`.

---

## 7. Remaining Work

| Item | Status | Recommendation |
|------|--------|----------------|
| **Expired ads auto-processing** | Not implemented | Add a cron job to set `status='expired'` when `expires_at` passes. |
| **Server-side profile persistence** | Not implemented | Migrate profile fields (country/city/bio/social) to backend. |
| **Rich analytics charts** | Basic | Add time-series aggregation from `ad_statistics` for daily/weekly charts. |
| **Image upload in `/api/my-ads`** | Uses URL strings | Wire `/api/my-ads` to the existing `multer` upload middleware for file uploads. |
| **Admin moderation UI** | Reuse marketplace-hub | Consider a dedicated `/admin/moderation` page. |

---

*Adnazo — Advertisement Management Report*