# Domain Validation Report

**Phase:** 16.1  
**Date:** 2026-08-13  
**Domain:** adnazo.com  
**Status:** Pending DNS Cutover

---

## Summary

| Check | Result |
|-------|--------|
| SSL certificate valid | ✅ Yes |
| HTTPS accessible | ✅ |
| HTTP → HTTPS redirect | ⚠️ |
| HSTS enabled | ✅ |
| Application deployed | ⚠️ |
| /healthz | 404 |
| /ready | 404 |

---

## Findings

Domain resolves to GoDaddy placeholder — DNS must point to Adnazo production server


### Current State
The domain **https://adnazo.com** currently serves a **GoDaddy placeholder page** ("Lancement imminent"), not the Adnazo Node.js application.

### Required Actions
1. Point DNS A/AAAA records to production server IP
2. Configure reverse proxy (Nginx/Caddy) with SSL (Let's Encrypt)
3. Set `APP_URL=https://adnazo.com` and `ALLOWED_ORIGINS=https://adnazo.com,https://www.adnazo.com`
4. Enable HSTS at reverse proxy: `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
5. Configure www redirect (recommend: www → apex or apex → www — pick one)
6. Verify `curl https://adnazo.com/healthz` returns `{"status":"ok"}`


---

## Technical Details

| Field | Value |
|-------|-------|
| Server | DPS/2.0.0+sha-4afbba9 |
| Content-Type | text/html;charset=utf-8 |
| HSTS Header | max-age=63072000; includeSubDomains; preload |
| WWW resolves to | https://www.adnazo.com |

---

**Domain Validation:** PENDING — DNS cutover required
