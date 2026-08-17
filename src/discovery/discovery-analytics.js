/**
 * Discovery Analytics — Adnazo Discovery MVP (Phase 17.1)
 *
 * Tracks:
 *   - searches
 *   - successful_recoveries
 *   - failed_searches
 *   - platform_usage
 *   - city_usage
 *   - category_usage
 *
 * Storage adapter shape: { run(sql, params), get(sql, params), all(sql, params) }.
 * All writes are best-effort (never throw into the HTTP response path).
 */
class DiscoveryAnalytics {
  constructor(adapter) {
    this.db = adapter;
  }

  _safe(fn) {
    try {
      return fn();
    } catch (e) {
      return undefined;
    }
  }

  trackSearch(input = {}) {
    if (!this.db) return false;
    return this._safe(() =>
      this.db.run(
        `INSERT INTO ad_search_logs
           (query, country, city, category, gender, platform, date_range, results_count, session_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.keyword || input.query || null,
          input.country || null,
          input.city || null,
          input.category || null,
          input.gender || null,
          input.platform || null,
          input.date_range || null,
          Number(input.results_count) || 0,
          input.session_id || null
        ]
      )
    );
  }

  trackRecoveryEvent(input = {}) {
    if (!this.db) return false;
    return this._safe(() =>
      this.db.run(
        `INSERT INTO ad_recovery_events
           (query, country, city, category, gender, platform, date_range, candidates_count, selected_ad_id, outcome)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.query || input.keyword || null,
          input.country || null,
          input.city || null,
          input.category || null,
          input.gender || null,
          input.platform || null,
          input.date_range || null,
          Number(input.candidates_count) || 0,
          input.selected_ad_id || null,
          input.outcome || 'pending'
        ]
      )
    );
  }

  /**
   * Aggregate summary report across the tracked dimensions.
   */
  summary() {
    if (!this.db) return {};
    const totalSearches = this._safe(() => this.db.get('SELECT COUNT(*) AS count FROM ad_search_logs'));
    const totalRecoveries = this._safe(() => this.db.get('SELECT COUNT(*) AS count FROM ad_recovery_events'));
    const successfulRecoveries = this._safe(() =>
      this.db.get("SELECT COUNT(*) AS count FROM ad_recovery_events WHERE outcome = 'confirmed'")
    );
    const failedSearches = this._safe(() =>
      this.db.get('SELECT COUNT(*) AS count FROM ad_search_logs WHERE results_count = 0')
    );
    const platformUsage = this._safe(() =>
      this.db.all(
        `SELECT platform, COUNT(*) AS count FROM ad_search_logs WHERE platform IS NOT NULL GROUP BY platform ORDER BY count DESC`
      )
    );
    const cityUsage = this._safe(() =>
      this.db.all(
        `SELECT city, COUNT(*) AS count FROM ad_search_logs WHERE city IS NOT NULL GROUP BY city ORDER BY count DESC LIMIT 20`
      )
    );
    const categoryUsage = this._safe(() =>
      this.db.all(
        `SELECT category, COUNT(*) AS count FROM ad_search_logs WHERE category IS NOT NULL GROUP BY category ORDER BY count DESC LIMIT 20`
      )
    );

    const toCount = (row) => (row && row.count ? Number(row.count) : 0);

    return {
      total_searches: toCount(totalSearches),
      total_recoveries: toCount(totalRecoveries),
      successful_recoveries: toCount(successfulRecoveries),
      failed_searches: toCount(failedSearches),
      platform_usage: platformUsage || [],
      city_usage: cityUsage || [],
      category_usage: categoryUsage || []
    };
  }
}

module.exports = { DiscoveryAnalytics };