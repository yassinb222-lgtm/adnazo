# Adnazo Ad Discovery Engine
## DATABASE_SCALABILITY_REPORT

**Phase:** 17.0 (Architecture Audit Only)
**Date:** 2026-08-13
**Status:** ANALYSIS ONLY — NO SCHEMA CHANGES

---

## 1. Purpose

Assess whether the current database layer can support tens of millions of cross-platform advertisements, and define the missing indexes, partitioning strategy, and storage requirements.

---

## 2. Current Database Reality

### 2.1 Engine & Access

- **Engine:** SQLite via `better-sqlite3` (`db.js`).
- **Journal mode:** WAL (`db.pragma("journal_mode = WAL")`).
- **Foreign keys:** ON.
- **Access layer:** a thin `pool.query()` wrapper that rewrites `$1` placeholders to `?` and converts `ILIKE` → `LIKE`.
- **Configuration observed in seed tooling:** `synchronous = NORMAL`, `cache_size = -20000` (20 MB), `temp_store = MEMORY`.

### 2.2 Concurrency Model

SQLite WAL allows **one writer at a time** with concurrent readers. The platform runs the web server, worker processes, and seed tooling against a single file (`adsmarket.db`).

**Implication:** For a heavily written ad-index (bulk ingestion of millions of ads, dedupe, enrichment writes) this is a hard ceiling. A busy search workload plus an ingestion workload will contend on the single writer.

### 2.3 Schema Fragmentation Risk

Multiple `ads` table definitions exist across migrations and test scaffolding:

- `migrations/create_ads_table.sql` uses PostgreSQL-style `SERIAL` (not SQLite).
- `migrations/create_ads_table_full.sql`, `create_ads_table_full_schema.sql`, `create_ads_table_with_advertiser_fk.sql` are `SERIAL`-based.
- The **runtime** SQLite schema is generated in `scripts/seed-system.js` / `server.js` using `INTEGER PRIMARY KEY AUTOINCREMENT`.

This indicates the migration `.sql` files are **intent documents** while the true schema lives in JavaScript bootstrap code. For an ad-index system this creates drift risk that must be resolved before scaling.

---

## 3. Can the Current Database Hold Tens of Millions of Ads?

**Short answer: physically possible, operationally inadvisable.**

| Dimension | Assessment |
|-----------|-----------|
| Row count | SQLite *can* hold 10M–50M+ rows in a single file, but |
| Single-writer | Bulk ingest + concurrent search writes will serialize |
| File size | A single multi-hundred-GB file becomes slow to vacuum/backup/replicate |
| No FTS | Text search is `LIKE`, not an inverted index |
| No partitioning | No native table partitioning; range queries scan |
| No read replicas | Can't horizontally scale reads for a busy search API |

**Verdict:** The current SQLite design supports the **existing marketplace** scale (the seed tooling models up to ~500K ads in "large" mode), but it is **not suitable for a 10M–50M ad-index serving interactive discovery search**.

---

## 4. Missing Indexes

### 4.1 Existing ad indexes (from `migrations/create_ads_indexes.sql`)

```
idx_ads_country (country)
idx_ads_city    (city)
idx_ads_category(category)
idx_ads_brand   (brand)
idx_ads_status  (status)
idx_ads_created (created_at)
```

### 4.2 Gaps

The current single-column indexes cannot satisfy the faceted queries the discovery engine needs (`platform + country + city + category + gender + date range`).

| Missing index (recommended) | Purpose |
|------------------------------|---------|
| `(platform, country, city, status)` | platform+geo filtered searches |
| `(platform, category, status)` | platform+category discovery |
| `(platform, first_seen)` | date-range recovery ("last week") |
| `(country, city, category, first_seen)` | geo + category + time |
| `(gender, category)` | gender-sensitive discovery |
| `(brand, category, status)` | brand browse |
| Full-text index (FTS5 or external) | tokenized/ranked text search |
| Covering index for search result columns | avoid row lookups |

> Even with these indexes, SQLite remains single-writer and cannot serve high concurrent faceted queries at scale. Indexes mitigate, but do not solve, the scale problem.

---

## 5. Missing Partitioning Strategy

There is **no partitioning strategy** today. SQLite does not support native declarative partitioning (unlike PostgreSQL).

### 5.1 Recommended Strategy (PostgreSQL)

Partition the ad-index table **by range on `first_seen` (monthly)**:

- Hot partitions (recent months) stay on fast storage.
- Cold partitions (older months) can be moved to cheaper storage or compacted.
- Queries with a date filter ("last week") prune to a single recent partition.
- Time-series retention (e.g., "keep only 24 months of imported ads") becomes `DROP PARTITION`.

### 5.2 If Sticking with SQLite (short-term only)

- Split by **shard files per platform** or **per month** (one database per shard).
- Use a separate **read model** in a search backend so SQLite is never queried keyword-wise at scale.
- Keep SQLite as the marketplace system of record, not the discovery serving layer.

---

## 6. Storage Requirements

### 6.1 Per-Ad Cost Model

| Component | Image ad | Video ad |
|-----------|----------|----------|
| Metadata row | ~2 KB | ~2 KB |
| Creative (original) | ~250 KB | ~5 MB |
| Thumbnail set (2–3 sizes) | ~60 KB | ~150 KB |
| Embedding (768-d fp32) | ~3 KB | ~3 KB (text) + optional image embedding |
| Manifest/metadata JSON | ~1 KB | ~1 KB |

### 6.2 Total at Scale

| Volume | Metadata | Creatives (est.) | Embeddings | Total (est.) |
|--------|----------|------------------|-----------|--------------|
| 1M ads | 2 GB | 250 GB | 4 GB | ~0.25 TB |
| 10M ads | 20 GB | 2.5 TB | 40 GB | ~2.5 TB |
| 50M ads | 100 GB | 12.5 TB | 200 GB | ~12.5 TB |
| 100M ads | 200 GB | 25 TB | 400 GB | ~25 TB |

> Creatives dominate. Video-heavy catalogs (TikTok/Instagram Reels) skew storage dramatically higher. Object storage (R2/S3 — already integrated) is the right home; do not store originals in the metadata DB.

### 6.3 Cost Levers

- Store originals in object storage (already present: Cloudflare R2 + S3 SDK).
- Retain only thumbnails + metadata in hot search documents.
- Tier cold creatives to archive storage after an ad's run window ends.
- Compress/downscale thumbnails to WebP/AVIF.
- Cap embedding dimensionality (e.g., 384-d) if cost is a concern.

---

## 7. Throughput & Bottlenecks

| Bottleneck | Current | Target |
|-----------|---------|--------|
| Write concurrency | 1 writer (SQLite) | Many parallel writers (PostgreSQL/managed search) |
| Text search | `LIKE` full scan | Inverted index / BM25 |
| Facet aggregation | in-JS filtering | Index-time facets/aggregations |
| Date-range filter | JS `startsWith` on strings | Range-partitioned index scan |
| Dedupe | none | Deterministic key + pHASH in pipeline |

---

## 8. Recommended Data Architecture

1. **Keep existing SQLite** as the marketplace transactional source of truth (do not rip-and-replace).
2. **Add a canonical ad-index read model** in PostgreSQL (partitioned) or a managed search backend.
3. **Store creatives** in object storage (R2/S3).
4. **Store embeddings** in a dedicated vector store or `pgvector`.
5. **Project** marketplace ads + imported ads into the read model via the existing BullMQ pipeline.

---

## 9. Migration Path (Zero-Disruption)

1. Establish the canonical ad document and read-model schema.
2. Backfill existing marketplace ads into the read model.
3. Dual-run search (old surface + new discovery surface).
4. Enable incremental projection via queue workers.
5. Route discovery/recovery traffic to the new backend; deprecate legacy search after parity.

---

## 10. Verdict

| Question | Answer |
|----------|--------|
| Can current DB support tens of millions of ads? | **For bulk storage only, not for interactive discovery search** |
| Missing indexes? | Yes — composite facet/date indexes, plus a full-text index |
| Missing partitioning? | Yes — none exists; range partitioning (PostgreSQL) recommended |
| Storage adequate? | Object storage is adequate for creatives; metadata DB must move to a scalable engine |

**Database Readiness: Low for target scale. The engine must be separated from the SQLite marketplace core.**

---

*This document is part of the Phase 17.0 architecture audit package. It is advisory only and introduces no schema, index, or table changes.*