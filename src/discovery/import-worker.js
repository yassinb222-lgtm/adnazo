/**
 * Discovery Import Worker — Adnazo Discovery (Phase 17.2 / Phase 5)
 *
 * BullMQ consumer for discovery-imports queue.
 * Uses AdProvider + ImportPipeline for legal provider syncs.
 */
const { Worker } = require('bullmq');
const { buildAdProviderManager, syncProvider } = require('../providers');
const { AdIndexService } = require('./ad-index-service');
const { createSqliteAdapter } = require('./sqlite-adapter');
const freshness = require('./freshness-service');
const { processMeiliUpsert, processMeiliDelete, processMeiliRepairJob } = require('./meilisearch-worker');
const { db } = require('../../db');

const connection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379', 10),
  password: process.env.REDIS_PASSWORD || undefined,
  maxRetriesPerRequest: null,
};

const QUEUE_NAME = 'discovery-imports';

function buildManager() {
  return buildAdProviderManager();
}

async function processDiscoveryJob(job, manager = buildManager()) {
  const name = (job && job.name) || job;
  const data = (job && job.data) || {};

  switch (name) {
    case 'meta_sync':
    case 'google_sync': {
      const sourceKey = data.source_key || (name === 'meta_sync' ? 'meta' : 'google');
      return syncProvider(sourceKey);
    }

    case 'reindex': {
      const index = new AdIndexService(createSqliteAdapter(db));
      return index.syncFromMarketplace();
    }

    case 'cleanup': {
      const counts = freshness.applyFreshness();
      try {
        db.prepare(
          "DELETE FROM discovery_sync_runs WHERE finished_at IS NOT NULL AND finished_at < datetime('now', '-30 days')"
        ).run();
      } catch (e) {
        // Non-fatal
      }
      return counts;
    }

    case 'meili_upsert':
      return processMeiliUpsert(data);

    case 'meili_delete':
      return processMeiliDelete(data);

    case 'meili_repair':
      return processMeiliRepairJob(data);

    default:
      throw new Error(`Unknown discovery import job: ${name}`);
  }
}

function createDiscoveryWorker() {
  return new Worker(
    QUEUE_NAME,
    async (job) => processDiscoveryJob(job),
    {
      connection,
      concurrency: 5,
      limiter: { max: 20, duration: 1000 },
    }
  );
}

module.exports = {
  QUEUE_NAME,
  connection,
  buildManager,
  processDiscoveryJob,
  createDiscoveryWorker,
};
