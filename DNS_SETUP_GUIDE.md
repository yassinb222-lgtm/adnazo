# DNS Setup Guide — adnazo.com

**Phase:** 16.8  
**Registrar:** GoDaddy (nameservers: `ns69.domaincontrol.com`, `ns70.domaincontrol.com`)  
**Current state:** Domain points to GoDaddy Website Builder — **not** Adnazo

---

## Prerequisites

1. VPS provisioned and Adnazo deployed (`scripts/deploy-production.sh`)
2. Know your VPS **public IPv4 address** (e.g. `203.0.113.50`)
3. Optional: SSL certificates installed (`scripts/setup-ssl.sh`)

---

## Records to Create / Update

### Apex domain (`adnazo.com`)

| Type | Host | Value | TTL |
|------|------|-------|-----|
| **A** | `@` | `YOUR_VPS_PUBLIC_IP` | 600 (10 min) or 3600 |

### WWW subdomain (`www.adnazo.com`)

**Option A — A record (recommended, simplest)**

| Type | Host | Value | TTL |
|------|------|-------|-----|
| **A** | `www` | `YOUR_VPS_PUBLIC_IP` | 600 |

**Option B — CNAME to apex**

| Type | Host | Value | TTL |
|------|------|-------|-----|
| **CNAME** | `www` | `adnazo.com` | 600 |

### Records to REMOVE or disable

| Record | Reason |
|--------|--------|
| GoDaddy Website Builder forwarding | Conflicts with Adnazo |
| Old A records → `13.248.243.5`, `76.223.105.230` | GoDaddy parking IPs |
| Any `@` CNAME flattening to GoDaddy | Replace with A → VPS |

### Optional (later)

| Type | Host | Value | Purpose |
|------|------|-------|---------|
| AAAA | `@` | VPS IPv6 | Only if VPS has static IPv6 |
| TXT | `@` | SPF record | Email deliverability (with SMTP) |

---

## GoDaddy Step-by-Step

1. Log in to [GoDaddy Domain Portfolio](https://dcc.godaddy.com/)
2. Select **adnazo.com** → **DNS** → **Manage DNS**
3. **Delete** or edit existing `@` A records pointing to GoDaddy IPs
4. **Add** A record: Name `@`, Value `YOUR_VPS_IP`, TTL 600 seconds
5. **Add** A record: Name `www`, Value `YOUR_VPS_IP`, TTL 600 seconds
6. Disable **Website Builder** / forwarding if active under domain settings
7. Save changes

---

## Propagation

- Typical propagation: **5 minutes – 48 hours**
- With TTL 600: most resolvers update within **10–30 minutes**

Check propagation:

```bash
# Linux / macOS / WSL
dig +short adnazo.com A
dig +short www.adnazo.com A
nslookup adnazo.com 8.8.8.8

# Expected: YOUR_VPS_PUBLIC_IP (not 13.248.243.5 or 76.223.105.230)
```

Online: https://www.whatsmydns.net/#A/adnazo.com

---

## Verification Steps

After DNS points to your VPS:

```bash
# 1. HTTP health (nginx proxies to app)
curl -s http://adnazo.com/healthz
# Expected: {"status":"ok"}

# 2. HTTPS (after SSL setup)
curl -s https://adnazo.com/healthz
# Expected: {"status":"ok"}

# 3. Ready probe (DB connected)
curl -s https://adnazo.com/ready
# Expected: {"status":"ready","db":"connected"}

# 4. No GoDaddy placeholder
curl -s https://adnazo.com | head -20
# Expected: Adnazo HTML — NOT "Lancement imminent"

# 5. WWW works
curl -sI https://www.adnazo.com/healthz | head -5
# Expected: HTTP/2 200
```

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Still shows GoDaddy page | Wait for TTL; clear browser cache; verify A records |
| `healthz` returns 404 | DNS not cut over yet, or nginx/app not running on VPS |
| SSL certificate error | Run `scripts/setup-ssl.sh`; ensure port 80 open for ACME |
| Connection refused | Check UFW allows 80/443; `docker compose ps` on VPS |

---

## Rollback

To revert to GoDaddy placeholder temporarily:

1. Change `@` A record back to GoDaddy-provided IP
2. Re-enable Website Builder in GoDaddy dashboard

Keep VPS running for quick re-cutover.
