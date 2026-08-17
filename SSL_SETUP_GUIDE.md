# SSL Setup Guide — Let's Encrypt

**Phase:** 16.8  
**Domain:** adnazo.com, www.adnazo.com  
**Script:** `scripts/setup-ssl.sh`  
**Certificate path:** `nginx/ssl/fullchain.pem`, `nginx/ssl/privkey.pem`

---

## Prerequisites

1. VPS with Adnazo stack running (`docker compose -f docker-compose.production.yml up -d`)
2. **Port 80 open** to the internet (required for Let's Encrypt HTTP-01 validation)
3. DNS A records for `adnazo.com` and `www.adnazo.com` point to this VPS  
   *(Or use DNS before SSL only if using standalone certbot — port 80 must reach this server)*
4. Email address for Let's Encrypt notifications

---

## Method 1 — Automated Script (Recommended)

On the VPS, from the project root:

```bash
export DOMAIN=adnazo.com
export SSL_EMAIL=admin@adnazo.com
export STAGING=false   # set true for test certificates first

sudo bash scripts/setup-ssl.sh
```

The script will:

1. Create `nginx/ssl/` directory
2. Install certbot (if missing)
3. Stop nginx container temporarily
4. Issue certificate via certbot standalone (port 80)
5. Copy certs to `nginx/ssl/`
6. Restart nginx
7. Add cron job for auto-renewal at 03:00 daily

---

## Method 2 — Manual Certbot

```bash
sudo apt-get update && sudo apt-get install -y certbot

# Stop nginx to free port 80
docker compose -f docker-compose.production.yml stop nginx

# Issue certificate
sudo certbot certonly --standalone \
  -d adnazo.com \
  -d www.adnazo.com \
  --email admin@adnazo.com \
  --agree-tos \
  --no-eff-email

# Copy to nginx ssl directory
mkdir -p nginx/ssl
sudo cp /etc/letsencrypt/live/adnazo.com/fullchain.pem nginx/ssl/
sudo cp /etc/letsencrypt/live/adnazo.com/privkey.pem nginx/ssl/
sudo chmod 644 nginx/ssl/fullchain.pem
sudo chmod 600 nginx/ssl/privkey.pem

# Restart stack
docker compose -f docker-compose.production.yml up -d nginx
```

---

## nginx TLS Configuration

Already configured in `nginx/conf.d/production.conf`:

- Listens on **443 ssl http2**
- TLS **1.2** and **1.3** only
- **HSTS** header: `max-age=31536000; includeSubDomains; preload`
- HTTP → HTTPS redirect on port 80

Verify nginx loads certs:

```bash
docker compose -f docker-compose.production.yml exec nginx nginx -t
docker compose -f docker-compose.production.yml restart nginx
```

---

## Auto-Renewal

Let's Encrypt certificates expire every **90 days**.

### Cron (added by setup-ssl.sh)

```cron
0 3 * * * certbot renew --quiet --deploy-hook 'docker compose -f docker-compose.production.yml restart nginx'
```

### Manual renewal test

```bash
sudo certbot renew --dry-run
```

### After renewal — reload nginx

```bash
sudo cp /etc/letsencrypt/live/adnazo.com/fullchain.pem nginx/ssl/fullchain.pem
sudo cp /etc/letsencrypt/live/adnazo.com/privkey.pem nginx/ssl/privkey.pem
docker compose -f docker-compose.production.yml restart nginx
```

---

## Validation Steps

```bash
# 1. HTTPS responds
curl -sI https://adnazo.com | head -10

# 2. HTTP redirects to HTTPS
curl -sI http://adnazo.com | grep -i location
# Expected: Location: https://adnazo.com/

# 3. HSTS header present
curl -sI https://adnazo.com | grep -i strict-transport
# Expected: Strict-Transport-Security: max-age=31536000...

# 4. Certificate details
echo | openssl s_client -connect adnazo.com:443 -servername adnazo.com 2>/dev/null | openssl x509 -noout -dates -subject

# 5. TLS version (1.2+)
echo | openssl s_client -connect adnazo.com:443 -tls1_2 2>/dev/null | head -5

# 6. App health over HTTPS
curl -s https://adnazo.com/healthz
# Expected: {"status":"ok"}
```

Online SSL test: https://www.ssllabs.com/ssltest/analyze.html?d=adnazo.com

---

## Staging Certificates (Testing)

Avoid rate limits while testing:

```bash
STAGING=true sudo bash scripts/setup-ssl.sh
```

Staging certs are **not trusted** by browsers — use only for pipeline testing.

---

## Troubleshooting

| Error | Solution |
|-------|----------|
| Port 80 in use | Stop nginx: `docker compose stop nginx` before certbot |
| DNS not pointing here | Fix A records first; certbot validates domain ownership |
| Permission denied on nginx/ssl | `sudo chown -R $USER:$USER nginx/ssl` before copy |
| nginx fails to start | Check cert paths: `ls -la nginx/ssl/` |
| Rate limit exceeded | Wait 1 hour; use `STAGING=true` for tests |
