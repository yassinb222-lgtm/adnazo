# Adnazo Public API Documentation

**Version:** 1.0 (Phase 6)  
**Base URL:** `https://adnazo.com/api`  
**Scope:** Public and authenticated user endpoints only. Admin endpoints are excluded.

---

## Authentication

Obtain a JWT by logging in:

```http
POST /api/auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "your-password"
}
```

Use the token on protected routes:

```http
Authorization: Bearer <jwt_token>
```

---

## Discovery

### Search imported ads

```http
GET /api/discovery/search?keyword=samsung&nlu=1&platform=meta&limit=50
```

| Parameter | Description |
|-----------|-------------|
| `keyword` / `q` | Search text |
| `nlu` | `1` — parse natural language (Arabic/English) |
| `platform` / `provider` | Filter by source (`meta`, `google`, `adnazo`) |
| `country`, `city`, `category`, `gender` | Structured filters |
| `limit`, `offset` | Pagination |

### Recover a previously seen ad

```http
POST /api/discovery/recover
Content-Type: application/json

{
  "query": "اعلان هاتف سامسونج في الرباط",
  "limit": 20
}
```

### Browse advertisers

```http
GET /api/discovery/advertisers?limit=50&offset=0
```

### Other discovery endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/discovery/ad/:id` | Single imported ad |
| GET | `/api/discovery/platforms` | Legal source platforms |
| GET | `/api/discovery/trending` | Trending categories |
| GET | `/api/discovery/categories` | Category counts |
| GET | `/api/discovery/sources` | Compliance registry |

---

## Favorites

Requires authentication.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/favorites` | List user favorites |
| POST | `/api/favorites` | Add favorite `{ "adId": 123 }` |
| DELETE | `/api/favorites/:adId` | Remove favorite |

---

## Marketplace Ads

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/ads` | List ads (`page`, `limit`, filters) |
| GET | `/api/ads/:id` | Ad details |
| GET | `/api/search` | Marketplace search |

---

## Company & Contact

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/public/company` | Company info, support email, legal address |
| POST | `/api/public/contact` | Contact form `{ name, email, topic, message }` |

---

## Rate Limits

Discovery search and recovery endpoints are rate-limited per IP. Authenticated routes apply standard API limits.

---

## Support

- **Email:** support@adnazo.com  
- **Privacy:** privacy@adnazo.com  
- **Documentation:** https://adnazo.com/api-docs.html
