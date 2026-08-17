# Discovery API Guide
## Adnazo Discovery MVP — Phase 17.1

**Base path:** `/api/discovery`
**Format:** JSON
**Auth:** Public EXCEPT where noted. (No auth required for MVP discovery endpoints.)

---

## Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/discovery/search` | Faceted ad search across the unified index |
| POST | `/api/discovery/recover` | Structured or natural-language ad recovery |
| GET | `/api/discovery/ad/:id` | Fetch a single ad by index id |
| GET | `/api/discovery/trending` | Trending categories by count |
| GET | `/api/discovery/categories` | Category facet list with counts |
| GET | `/api/discovery/platforms` | Legal source registry with counts |
| GET | `/api/discovery/sources` | Compliance source report |
| GET | `/api/discovery/analytics` | Search/recovery analytics summary |

---

## 1. Search

```
GET /api/discovery/search?keyword=black%20jacket&city=Nador&platform=meta&category=Fashion&gender=men&date_range=last_7_days&limit=50&offset=0
```

### Query parameters

| Param | Type | Notes |
|-------|------|-------|
| `keyword` / `q` | string | Substring match on title/description/advertiser |
| `country` | string | Exact |
| `city` | string | Exact |
| `category` | string | Exact |
| `gender` | string | `men` | `women` | `kids` (omit or `all` for no filter) |
| `platform` | string | Canonical source key |
| `date_range` | string | Preset or `any` |
| `limit` | int | 1–100, default 50 |
| `offset` | int | default 0 |
| `session_id` | string | Optional analytics correlation |

### Response

```json
{
  "success": true,
  "query": "black jacket",
  "rows": [ { "id": 1, "ad_title": "...", "...": "..." } ],
  "total": 1,
  "limit": 50,
  "offset": 0,
  "filters": { "keyword": "black jacket" }
}
```

---

## 2. Recover

See `AD_RECOVERY_GUIDE.md` for full usage. Accepts either structured filters or a
natural-language `query`.

```
POST /api/discovery/recover
Content-Type: application/json

{ "query": "I saw a men's black jacket ad in Nador on Facebook last week" }
```

Response shape:

```json
{
  "success": true,
  "parsed": { "...": "..." },
  "results": [ { "ad": { "...": "..." }, "score": 110, "reasons": ["..."] } ],
  "total": 1
}
```

---

## 3. Single ad

```
GET /api/discovery/ad/12
```

```json
{ "success": true, "ad": { "id": 12, "ad_title": "...", "...": "..." } }
```

Returns `404` with `{ success: false, error: "Advertisement not found" }` if missing.

---

## 4. Trending

```
GET /api/discovery/trending?limit=10
```

```json
{ "success": true, "trending": [ { "category": "Fashion", "count": 42 } ] }
```

---

## 5. Categories

```
GET /api/discovery/categories
```

```json
{ "success": true, "categories": [ { "category": "Fashion", "count": 42 } ] }
```

---

## 6. Platforms / Sources

```
GET /api/discovery/platforms
GET /api/discovery/sources
```

Platforms returns the legal source registry enriched with active-ad counts.
Sources returns the compliance report (allow-list, attribution, API limits).

```json
{
  "success": true,
  "platforms": [
    { "source_key": "meta", "display_name": "Meta Ad Library", "count": 42, "rate_limit_per_min": 60 }
  ]
}
```

---

## 7. Analytics

```
GET /api/discovery/analytics
```

```json
{
  "success": true,
  "analytics": {
    "total_searches": 100,
    "total_recoveries": 10,
    "successful_recoveries": 4,
    "failed_searches": 12,
    "platform_usage": [ { "platform": "meta", "count": 40 } ],
    "city_usage": [ { "city": "Nador", "count": 8 } ],
    "category_usage": [ { "category": "Fashion", "count": 30 } ]
  }
}
```

---

## Canonical Platform Keys

| Key | Meaning |
|-----|---------|
| `adnazo` | Adnazo Marketplace ads |
| `adnazo_store` | Adnazo Store promos |
| `meta` | Meta Ad Library (Facebook + Instagram) |
| `google` | Google Ads Transparency |

Friendly aliases accepted by the query parser: `facebook`, `instagram`, `tiktok`, `google ads`, etc.

---

## Error Handling

All endpoints return `{ success: false, error: "<message>" }` on failure with the
appropriate HTTP status (400/404/500). Search/recovery/trending/categories/platforms
never throw user data into error responses.

---

*Part of the Phase 17.1 Discovery MVP.*