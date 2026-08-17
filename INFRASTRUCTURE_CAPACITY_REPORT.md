# Adnazo Ad Discovery Engine
## INFRASTRUCTURE_CAPACITY_REPORT

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** ANALYSIS ONLY — NO INFRASTRUCTURE CHANGES

---

## 1. Purpose

Assess expected storage growth, search performance bottlenecks, scaling requirements, and the recommended architecture for hosting a cross-platform advertising discovery engine at 10M–50M+ ads.

---

## 2. Current Infrastructure Inventory

| Layer | Asset | Notes |
|-------|-------|-------|
| App runtime | Node.js / Express monolith (`server.js`) | Single process + `worker.js` |
| Database | SQLite via `better-sqlite3` (WAL) | Single writer |
| Cache | Redis (`infrastructure/redis-cache.js`) | Cache-aside, TTL 300s default |
| Queue | BullMQ + Redis (`infrastructure/queue.js`) | `email, sms, notifications, payments, imports, exports, reports, analytics, media, default` |
| Worker | `worker.js` | Background jobs |
| Object storage | Cloudflare R2 / S3 (`src/storage/r2-storage.js`, `storage-provider.js`) | Creatives/media |
| CDN | R2 CDN config (`src/storage/cdn-config.js`) | Media delivery |
| Search | **None (LIKE + JS in-memory)** | No external search engine |
| Vector store | **None** | No embeddings |
| Monitoring | Prometheus/Grafana/Loki, Sentry, `health-monitor.js`, `metrics.js`, `error-tracking.js` | Observability mature |
| Scaling | `infrastructure/auto-scaling.js`, `high-availability.js` | Mostly policy/scripting; DB is not horizontally scalable |
| Deployment | Docker, nginx, GitHub Actions CI/CD | Present |

---

## 3. Expected Storage Growth

### 3.1 Driver Analysis

The dominant cost is **creative assets**, not metadata. Social ads increasingly skew to **video** (TikTok, Instagram Reels, Facebook Reels).

| Media type | Assumed share | Est. creative size |
|------------|---------------|--------------------|
| Image | 60% | ~250 KB (original) + ~60 KB thumbnails |
| Video | 40% | ~5 MB (original) + ~150 KB thumbnails |

### 3.2 Storage Projections

| Catalog | Metadata | Creatives (blended) | Embeddings (768-d) | Total (est.) |
|---------|----------|---------------------|--------------------|--------------|
| 1M ads | ~2 GB | ~0.25 TB | ~4 GB | **~0.26 TB** |
| 5M ads | ~10 GB | ~1.3 TB | ~20 GB | **~1.3 TB** |
| 10M ads | ~20 GB | ~2.6 TB | ~40 GB | **~2.7 TB** |
| 50M ads | ~100 GB | ~13 TB | ~200 GB | **~13 TB** |
| 100M ads | ~200 GB | ~26 TB | ~400 GB | **~26 TB** |

### 3.3 Growth Rate Assumption (illustrative)

- Initial corpus: **1M–5M ads** at lean MVP.
- Growth: **+1M–5M ads/month** across platforms as connectors come online.
- Steady-state retention of **24 months** of imported ads implies an equilibrium catalog in the **tens of millions**.

---

## 4. Search Performance Bottlenecks

| Bottleneck | Severity | Explanation |
|-----------|----------|-------------|
| SQLite `LIKE '%q%'` | **Critical** | Full scan per query; no tokenization/inverted index |
| In-memory JS ranking | **Critical** | `aiSearch()` / `/api/ai-search` / `/api/discovery/search` load all active ads per request — O(N) |
| Facet computation in JS | **High** | Facets/counts computed per request over full result sets |
| Date-range via JS `startsWith` | **High** | No range-partition prune; scans |
| Single-writer DB | **High** | Ingestion + reads contend on one write lock |
| No read replicas | **High** | Search API cannot scale horizontally |
| No vector/embedding layer | **Critical** | No semantic retrieval for the flagship query |
| Object storage egress (if architected poorly) | **Medium** | Serve via CDN + thumbnails, not originals |

---

## 5. Scaling Requirements

### 5.1 To Serve 50M Ads at Target Latency

| Requirement | Target |
|-------------|--------|
| Search tier | Horizontally scalable managed search (OpenSearch/Meilisearch/Typesense) |
| Vector tier | Dedicated vector store or pgvector; optional ANN index |
| Metadata | PostgreSQL (partitioned by `first_seen`) OR keep SQLite as marketplace core + external read model |
| Creatives | Object storage + CDN (already present) |
| Ingestion | Queue workers (>=100 ads/sec/connector), horizontally scalable |
| Cache | Redis cache-aside for hot facets/trends/top-K |
| Observability | Extend existing Prometheus/Grafana/Loki with pipeline + search SLIs |

### 5.2 Capacity Plan by Phase

| Phase | Catalog | Compute | Notes |
|-------|---------|---------|-------|
| MVP (single country, 3 platforms) | 1M–5M | 2–4 app nodes + 1 search node + 1 vector node | Meilisearch/Typesense sufficient |
| Regional (MENA + FR/ES) | 10M–20M | 4–8 app nodes + 3 search nodes + managed vector | OpenSearch + Qdrant/pgvector |
| Global | 50M–100M | Multi-region, autoscaling, tiered storage | Full managed stack |

---

## 6. Recommended Architecture

### 6.1 Target Topology

```
                 [ CDN (R2) ]                         [ Observability ]
                       ▲                                    Prometheus/Grafana/Loki
                       │                                          ▲
[ Mobile / Web ]  →  [ API / BFF (Node, autoscaled) ]  ────────────┤
                       │                                          │
         ┌─────────────┼─────────────────────────────┐            │
         ▼             ▼                             ▼            │
   [ Search Tier ]  [ Vector Store ]  [ Redis cache ]             │
   OpenSearch /      Qdrant / pgvector   (hot sets)               │
   Meilisearch/Typesense                                          │
         ▲                                                        │
         │ ingestion (BullMQ)                                     │
         │                                                        │
   [ Indexing workers ]  ─────────────────────────────────────────┘
         │
         ├─▶ [ Metadata DB: PostgreSQL partitioned ]
         ├─▶ [ Object storage R2/S3 (creatives) ]
         └─▶ [ Compliance plane (retention/takedown/audit) ]
```

### 6.2 Why This Works

- **Search and storage are separated** from the marketplace monolith.
- **SQLite stays healthy** as the existing marketplace system of record (not the discovery serving layer).
- **Reuses** Redis, BullMQ, R2/S3/CDN, and monitoring already deployed.
- **Admits phased adoption** — small search engine first, scale later.

---

## 7. Cost Levers

- **Thumbnails + CDN**, not original creative egress.
- **Tiered object storage** — archive cold creatives after the ad run window.
- **Embedding dimensionality tuning** (384-d vs 768-d).
- **Caching** popular facets/trends; avoid recomputing per request.
- **Retention policy** — aggressively drop/tombstone expired or takedown'd ads.

---

## 8. Risks

| Risk | Impact | Mitigation |
|------|--------|-----------|
| Moving metadata off SQLite mid-flight | Downtime/data drift | Read-model projection + dual-run (no big-bang migration) |
| New search engine operational burden | Ops cost | Prefer managed offering initially |
| Video-heavy storage explosion | Cost | Tiering + retention + thumbnail-only in search doc |
| Connector rate limits/takedowns | Ingest stall | Backpressure + retries + tombstone pipeline |
| Embedding compute | High CPU/GPU at scale | Batch embed, cache, tiered storage |

---

## 9. Verdict

| Question | Answer |
|----------|--------|
| Is current infrastructure sufficient for 10M–50M ads? | **No** — search, vectors, and scalable metadata must be added |
| What is reusable? | Redis, BullMQ, R2/S3, CDN, monitoring, CI/CD, worker |
| Primary infra blocker? | No external search engine and a single-writer SQLite |

**Infrastructure Readiness: Moderate for MVP (lean search engine); Low for 50M+ scale.**

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no infrastructure changes.*