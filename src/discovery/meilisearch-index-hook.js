/**
 * Meilisearch Index Hook — enqueue incremental sync on ad_index changes (Phase 17.8A)
 */

function onAdIndexUpsert(row, options = {}) {
  if (!row || !row.id) return null;
  const queue = require('./meilisearch-queue');
  if (row.status && row.status !== 'active') {
    return queue.enqueueMeiliDelete(row.id, options);
  }
  return queue.enqueueMeiliUpsert(row, options);
}

function onAdIndexDelete(id, options = {}) {
  if (!id) return null;
  return require('./meilisearch-queue').enqueueMeiliDelete(id, options);
}

module.exports = {
  onAdIndexUpsert,
  onAdIndexDelete
};
