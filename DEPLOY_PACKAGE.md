# Adnazo VPS Deployment Package

**Phase:** 16.8  
**Target domain:** `adnazo.com`  
**Stack:** Docker Compose (app, nginx, redis, prometheus, grafana)

---

## Required Server Specs

| Tier | vCPU | RAM | Storage | Use case |
|------|------|-----|---------|----------|
| **Minimum** | 2 | 4 GB | 40 GB SSD | Dev/staging, <50 concurrent users |
| **Recommended** | 4 | 8 GB | 80 GB SSD | **Production launch** |
| **Enterprise** | 8 | 16 GB | 160 GB SSD | High traffic, monitoring headroom |

**Recommended providers:** Hetzner CPX31, DigitalOcean Premium 8GB, Vultr High Frequency 8GB, Linode Dedicated 8GB.

---

## Operating System

| Requirement | Value |
|-------------|-------|
| OS | **Ubuntu 22.04 LTS** or **Ubuntu 24.04 LTS** |
| Architecture | x86_64 (amd64) |
| Root access | Required (sudo) |
| Swap | 2 GB swap file recommended on 4 GB instances |

---

## Required Ports

### Public (internet-facing)

| Port | Protocol | Service | Required |
|------|----------|---------|----------|
| 22 | TCP | SSH (admin) | Yes — restrict to your IP if possible |
| 80 | TCP | HTTP (nginx → redirect + ACME) | Yes |
| 443 | TCP | HTTPS (nginx → app) | Yes |

### Internal only (do NOT expose publicly)

| Port | Service | Notes |
|------|---------|-------|
| 3000 | Node.js app | Docker internal network only |
| 6379 | Redis | Docker internal only |
| 9090 | Prometheus | Bind to localhost or VPN |
| 3001 | Grafana | Bind to localhost or VPN |

---

## Firewall Rules (UFW example)

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status
```

**Do not open:** 3000, 6379, 9090, 3001 to the public internet.

Optional — restrict SSH to your IP:

```bash
sudo ufw allow from YOUR_OFFICE_IP to any port 22
sudo ufw delete allow OpenSSH
```

---

## Docker Requirements

| Component | Minimum version |
|-----------|-----------------|
| Docker Engine | 24.x+ |
| Docker Compose plugin | v2.20+ (`docker compose`) |
| git | 2.x |

Install (Ubuntu 22.04/24.04):

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
docker --version
docker compose version
```

---

## RAM Usage Estimate (Recommended 8 GB VPS)

| Service | Estimated RAM |
|---------|---------------|
| Node.js app | 512 MB – 1.5 GB |
| nginx | 32 – 64 MB |
| Redis (256 MB cap) | 256 MB |
| Prometheus | 256 – 512 MB |
| Grafana | 128 – 256 MB |
| OS + Docker overhead | ~1 GB |
| **Total** | **~2.5 – 3.5 GB** (4 GB minimum, 8 GB recommended) |

---

## Storage Estimate

| Data | Initial | 12-month growth |
|------|---------|-----------------|
| SQLite database | ~15 MB | 100 MB – 2 GB |
| Docker images | ~1.5 GB | +500 MB |
| Uploads volume (local cache) | 0 – 1 GB | Depends on R2 fallback |
| Backups (`adnazo_backups`) | ~15 MB × 7 days | ~100 MB – 1 GB |
| Redis AOF | <100 MB | <500 MB |
| Prometheus metrics | ~500 MB | 1 – 5 GB |
| **Recommended disk** | **80 GB SSD** | Headroom for logs + backups |

Media at scale should live on **Cloudflare R2** (`STORAGE_PROVIDER=r2`), not on VPS disk.

---

## Deployment Files (repository)

| File | Purpose |
|------|---------|
| `Dockerfile.production` | Production Node.js image |
| `docker-compose.production.yml` | Full stack definition |
| `.env.production.template` | Secret template — copy to `.env.production` |
| `scripts/deploy-production.sh` | Deploy + health check |
| `scripts/setup-ssl.sh` | Let's Encrypt certificates |
| `nginx/conf.d/production.conf` | Reverse proxy + TLS + rate limits |
| `DNS_SETUP_GUIDE.md` | DNS cutover steps |
| `SSL_SETUP_GUIDE.md` | TLS setup steps |
| `PRODUCTION_GO_LIVE_CHECKLIST.md` | Pre-launch checklist |

---

## Quick Deploy Sequence

```bash
# 1. On VPS — clone repo
git clone <your-repo-url> adnazo && cd adnazo

# 2. Configure secrets
cp .env.production.template .env.production
nano .env.production   # fill all required values

# 3. Deploy stack (HTTP only until SSL)
bash scripts/deploy-production.sh

# 4. Issue TLS certificates
sudo bash scripts/setup-ssl.sh

# 5. Point DNS A records to this server's public IP

# 6. Verify
curl -s https://adnazo.com/healthz
```

---

## Post-Deploy Verification

```bash
npm run validate:vps-deploy   # local/repo validation
npm run audit:infra           # infrastructure audit
npm run certify:launch        # full launch certification (after DNS)
```
