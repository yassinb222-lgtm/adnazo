/**
 * Discovery Search Service — Meilisearch with SQLite fallback (Phase 17.8 / 17.8A)
 *
 * Flow: NLU → buildSearchQuery() → Meilisearch (sorted by recovery_score)
 * Falls back to AdIndexService.search() when Meilisearch is unavailable.
 */

const { filtersToBuildQuery } = require('./meilisearch-service');
const { scoreRecovery } = require('./nlu-parser');

function rankByRecovery(rows, entities) {
  if (!entities) return rows;
  return rows
    .map((row) => {
      const scored = scoreRecovery(row, entities);
      return { ...row, recovery_score: scored.recovery_score, match_reasons: scored.match_reasons };
    })
    .sort((a, b) => {
      const scoreDiff = (b.recovery_score || 0) - (a.recovery_score || 0);
      if (scoreDiff !== 0) return scoreDiff;
      return (b.publication_timestamp || 0) - (a.publication_timestamp || 0);
    });
}

async function discoverySearch({
  index,
  meili,
  filters = {},
  limit = 50,
  offset = 0,
  meiliQuery = null,
  nluEntities = null
}) {
  const safeLimit = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 100);
  const safeOffset = Math.max(parseInt(offset, 10) || 0, 0);

  const sqliteFallback = () => {
    const result = index.search(filters, safeLimit, safeOffset);
    let rows = result.rows;
    if (nluEntities) rows = rankByRecovery(rows, nluEntities);
    return { ...result, rows, limit: safeLimit, offset: safeOffset };
  };

  if (!meili) return sqliteFallback();

  try {
    const available = meili.available || await meili.connect();
    if (!available) return sqliteFallback();

    const query = meiliQuery || filtersToBuildQuery(filters);
    const meiliResult = await meili.search(query, { limit: safeLimit, offset: safeOffset });
    const rows = meiliResult.hits.map((hit) => ({ ...hit }));

    return {
      rows,
      total: meiliResult.total,
      limit: safeLimit,
      offset: safeOffset
    };
  } catch {
    return sqliteFallback();
  }
}

module.exports = { discoverySearch, rankByRecovery };
