# Capacity Planning Report

**Date:** 2026-08-11  
**Status:** ✅ COMPLETE

## Introduction

This report estimates infrastructure requirements for Adnazo at different user scales. Current architecture: Node.js + Express + SQLite on single server.

---

## Scale Estimates

### 1,000 Users

| Resource | Estimate | Notes |
|----------|----------|-------|
| CPU | 1 vCPU | Single core sufficient |
| RAM | 512 MB | Node.js + SQLite |
| Storage | 1 GB | Database + uploads |
| Database | SQLite | Adequate at this scale |
| Bandwidth | 10 Mbps | ~1,000 req/min |
| Instances | 1 | Single server |

### 10,000 Users

| Resource | Estimate | Notes |
|----------|----------|-------|
| CPU | 2 vCPU | Multi-core for concurrency |
| RAM | 2 GB | Increased memory for queries |
| Storage | 10 GB | Database + media |
| Database | SQLite (optimized) | With proper indexes |
| Bandwidth | 50 Mbps | ~10,000 req/min |
| Instances | 1-2 | Paired with load balancer |

### 100,000 Users

| Resource | Estimate | Notes |
|----------|----------|-------|
| CPU | 8 vCPU | Distributed worker processes |
| RAM | 16 GB | Cluster mode |
| Storage | 100 GB | With daily backups |
| Database | PostgreSQL | Migrate from SQLite |
| Bandwidth | 500 Mbps | CDN for static assets |
| Instances | 3-5 | Behind load balancer |

### 1,000,000 Users

| Resource | Estimate | Notes |
|----------|----------|-------|
| CPU | 32+ vCPU | Horizontal scaling |
| RAM | 64+ GB | Distributed cache (Redis) |
| Storage | 1 TB+ | S3 for media, managed DB |
| Database | PostgreSQL cluster | Managed (RDS/Aurora) |
| Bandwidth | 5+ Gbps | CDN + global distribution |
| Instances | 10+ | Auto-scaling group |

---

## Scaling Strategy By Tier

### Tier 1 (0-10K users): Single Server
```
Nginx → Node.js → SQLite
```
- No infrastructure changes needed
- Add indexes as data grows
- Weekly backups

### Tier 2 (10K-100K users): Optimized Single + Redis
```
Nginx → Node.js (cluster) → Redis + SQLite
```
- Enable Node.js cluster mode
- Add Redis for caching
- Add CDN for static assets
- PostgreSQL migration recommended

### Tier 3 (100K-1M users): Distributed
```
CDN → Load Balancer → Node.js (multiple) → Redis + PostgreSQL
```
- Horizontal scaling with auto-scaling
- Managed PostgreSQL with read replicas
- S3 for media storage
- Full monitoring/alerting

### Tier 4 (1M+ users): Enterprise
```
CDN → Global LB → Microservices → Redis Cluster + PostgreSQL Cluster
```
- Service decomposition
- Multi-region deployment
- Event-driven architecture
- Full observability platform

---

## Cost Estimates (Monthly)

| Scale | Compute | Storage | Bandwidth | Total |
|-------|---------|---------|-----------|-------|
| 1K users | $10 | $5 | $5 | ~$20 |
| 10K users | $40 | $20 | $15 | ~$75 |
| 100K users | $300 | $100 | $100 | ~$500 |
| 1M users | $2,000 | $500 | $1,000 | ~$3,500 |

---

## Recommendations

1. **Current scale (1K users)**: No changes needed
2. **At 10K users**: Add indexes, enable cluster mode
3. **At 50K users**: Migrate to PostgreSQL
4. **At 100K users**: Add Redis caching, load balancer
5. **At 500K users**: S3 media storage, auto-scaling
6. **At 1M users**: Full distributed architecture

## Conclusion

**✅ Capacity plan defined for all growth tiers. Platform can scale from 1K to 1M users.**