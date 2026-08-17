# VPS Recommendation

**Phase:** 16.7  
**Date:** 2026-08-13  
**Based on:** `docker-compose.production.yml`, SQLite DB ~13.5 MB, 5 compose services

## Workload Profile

- Node.js 20 API (`server.js` monolith)
- SQLite database (local file, 13.5 MB current)
- Redis 7 (256 MB maxmemory in compose)
- Nginx reverse proxy
- Prometheus + Grafana (self-hosted)
- Media via Cloudflare R2 (external — minimal VPS storage for uploads cache)

## Estimated Traffic (launch)

| Metric | Estimate |
|--------|----------|
| Concurrent users | 50–200 |
| Monthly page views | 50k–200k |
| Media storage | R2 (not VPS) |
| Egress | Moderate (API + static via nginx) |

## Sizing

| Tier | vCPU | RAM | Storage | Example providers |
|------|------|-----|---------|-------------------|
| **Minimum** | 2 | 4 GB | 40 GB SSD | Hetzner CPX21, DO Basic $24, Vultr 4GB |
| **Recommended** | 4 | 8 GB | 80 GB SSD | Hetzner CPX31, DO Premium $48, Linode 8GB |
| **Enterprise** | 8 | 16 GB | 160 GB SSD | Hetzner CPX51, DO CPU-Optimized, AWS t3.large |

## Recommendation

**Start with Recommended tier (4 vCPU / 8 GB RAM)** — provides headroom for Prometheus, Redis, SQLite growth, and nginx without swap thrashing during traffic spikes.

## Firewall (production)

- Public: **80**, **443** only
- Block: 3000, 6379, 9090, 3001 from internet (monitoring via VPN or SSH tunnel)
