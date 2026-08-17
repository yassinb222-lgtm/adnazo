# Production GO-LIVE Checklist

**Phase:** 16.8  
**Domain:** adnazo.com  
**Use this checklist on the VPS before and after DNS cutover.**

---

## 1. VPS Provisioning

- [ ] Ubuntu 22.04 or 24.04 LTS installed
- [ ] Minimum 4 vCPU / 8 GB RAM / 80 GB SSD (recommended)
- [ ] Static public IPv4 address assigned
- [ ] SSH key authentication enabled (password auth disabled)
- [ ] System packages updated (`sudo apt update && sudo apt upgrade -y`)

---

## 2. Docker & Firewall

- [ ] Docker Engine 24+ installed
- [ ] Docker Compose v2 installed (`docker compose version`)
- [ ] User added to `docker` group
- [ ] UFW enabled: allow 22, 80, 443 only
- [ ] Ports 3000, 6379, 9090, 3001 **not** exposed publicly

---

## 3. Repository & Environment

- [ ] Repository cloned to VPS
- [ ] `.env.production` created from `.env.production.template`
- [ ] `JWT_SECRET` set (32+ characters, random)
- [ ] `ALLOWED_ORIGINS` includes `https://adnazo.com,https://www.adnazo.com`
- [ ] `APP_URL=https://adnazo.com`
- [ ] `STRIPE_SECRET_KEY` set (live key for production)
- [ ] `STRIPE_WEBHOOK_SECRET` set (matches Stripe dashboard)
- [ ] `STRIPE_PUBLISHABLE_KEY` set
- [ ] `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` set
- [ ] `R2_BUCKET_NAME` and `R2_PUBLIC_URL` set
- [ ] `REDIS_URL=redis://redis:6379` (or with password)
- [ ] `PAYPAL_CLIENT_ID` / `PAYPAL_CLIENT_SECRET` set (if using PayPal)
- [ ] `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS` set
- [ ] Secrets audit passes: `node -e "require('./src/startup/validate-launch-secrets').assertLaunchSecretsOrExit({noExit:true})"`

---

## 4. Deploy Stack

- [ ] Platform migrations applied (`apply-revenue-platform.js`, etc.)
- [ ] `bash scripts/deploy-production.sh` completes without errors
- [ ] All containers healthy: `docker compose -f docker-compose.production.yml ps`
- [ ] `curl http://localhost/healthz` returns `{"status":"ok"}`
- [ ] `curl http://localhost/ready` returns DB connected

---

## 5. SSL / TLS

- [ ] `bash scripts/setup-ssl.sh` completed
- [ ] `nginx/ssl/fullchain.pem` and `privkey.pem` exist
- [ ] `curl https://localhost/healthz` works (or via domain after DNS)
- [ ] HTTP redirects to HTTPS
- [ ] HSTS header present
- [ ] Certbot auto-renewal cron configured
- [ ] `sudo certbot renew --dry-run` succeeds

---

## 6. DNS Cutover

- [ ] GoDaddy Website Builder disabled
- [ ] A record `@` → VPS public IP
- [ ] A record `www` → VPS public IP (or CNAME to apex)
- [ ] Old GoDaddy parking IPs removed (`13.248.243.5`, `76.223.105.230`)
- [ ] `dig +short adnazo.com` returns VPS IP
- [ ] `curl https://adnazo.com/healthz` returns 200
- [ ] Site shows Adnazo (not "Lancement imminent")

---

## 7. Payments & Webhooks

- [ ] Stripe webhook URL: `https://adnazo.com/api/payments/webhook/stripe`
- [ ] Stripe webhook test event delivered successfully
- [ ] PayPal webhook configured (if enabled)
- [ ] Test sandbox/live payment completes

---

## 8. Storage (R2)

- [ ] Test media upload via API succeeds
- [ ] Public URL resolves (`R2_PUBLIC_URL`)
- [ ] Delete/test object cleanup verified

---

## 9. Monitoring & Backups

- [ ] Prometheus accessible (localhost:9090 or VPN only)
- [ ] Grafana accessible (localhost:3001 or VPN only)
- [ ] Grafana admin password changed from default
- [ ] Manual backup test: backup orchestrator runs without error
- [ ] `BACKUP_DIR` volume mounted and writable
- [ ] Sentry DSN configured (optional but recommended)

---

## 10. Security Final Check

- [ ] `.env.production` not in git (`git status` clean)
- [ ] `/.env` returns 404 on public URL
- [ ] `/server.js` returns 404 on public URL
- [ ] Rate limiting active (auth + API)
- [ ] `npm run certify:launch` passes (after DNS live)

---

## 11. Post-Launch (24h)

- [ ] Monitor error logs: `docker compose logs -f app`
- [ ] Check Prometheus alerts
- [ ] Verify backup cron / scheduled backup ran
- [ ] SSL expiry > 60 days remaining
- [ ] Mobile app points to `https://adnazo.com` (production build)

---

## Sign-Off

| Role | Name | Date | Signature |
|------|------|------|-----------|
| DevOps | | | |
| Engineering | | | |
| Product | | | |

**GO-LIVE approved:** ☐ Yes ☐ No
