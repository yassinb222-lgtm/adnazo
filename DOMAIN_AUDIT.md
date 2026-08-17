# Domain Audit

**Phase:** 16.7  
**Date:** 2026-08-13  
**Domains:** adnazo.com, www.adnazo.com

## DNS Records (live lookup 2026-08-13)

### adnazo.com

| Record | Value |
|--------|-------|
| A | 76.223.105.230, 13.248.243.5 |
| AAAA | None |
| NS | ns70.domaincontrol.com, ns69.domaincontrol.com |

### www.adnazo.com

| Record | Value |
|--------|-------|
| A (via alias) | 13.248.243.5, 76.223.105.230 |
| CNAME | adnazo.com |

## Registrar & Nameservers

| Field | Value |
|-------|-------|
| Registrar | **GoDaddy** (inferred from `ns69.domaincontrol.com`, `ns70.domaincontrol.com`) |
| Nameservers | ns70.domaincontrol.com, ns69.domaincontrol.com |
| Current hosting target | **GoDaddy Website Builder** (IPs `13.248.243.5`, `76.223.105.230`) |

## Live Site Check

| URL | Result |
|-----|--------|
| https://adnazo.com | GoDaddy placeholder page — "Lancement imminent" |
| https://adnazo.com/healthz | **404 Not Found** |
| Powered by | GoDaddy Website Builder (`wsimg.com` assets) |

## Why the Domain Is Not Serving Adnazo

1. **DNS A records** point to **GoDaddy parking / Website Builder** infrastructure, not an Adnazo Node.js server.
2. **No reverse proxy** (your nginx stack) is in front of the domain — the domain never reaches `docker-compose.production.yml`.
3. **No TLS certificates** for your nginx exist in `nginx/ssl/` (only `.gitkeep`).
4. The **application has not been deployed** to any public IP associated with this domain.

**Required fix:** Deploy Adnazo on a VPS → obtain server IP → update GoDaddy DNS A records → run `scripts/setup-ssl.sh` → verify `/healthz`.
