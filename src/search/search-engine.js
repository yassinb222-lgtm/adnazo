/**
 * Search Engine (Phase 15.3)
 * Full-text, fuzzy, Arabic normalization, synonyms, suggestions, history.
 */
const { db } = require('../../db');
const { ensureSchema } = require('./discovery-platform-schema');
const {
    normalizeSearchText, buildSearchTerms, editDistance, correctSearchQuery
} = require('../discovery-utils');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const SUPPORTED_LANGUAGES = ['en', 'ar', 'fr'];

function expandSynonyms(query, language = 'en') {
    const terms = buildSearchTerms(query);
    const expanded = new Set(terms);
    for (const term of terms) {
        const normalized = normalizeSearchText(term);
        const rows = db.prepare(`
            SELECT synonym FROM search_synonyms
            WHERE is_active = 1 AND (language = ? OR language = 'all')
              AND (term = ? OR synonym = ?)
        `).all(language, normalized, normalized);
        for (const r of rows) expanded.add(r.synonym);
    }
    return [...expanded];
}

function fuzzyMatch(text, query, maxDistance = 2) {
    const normText = normalizeSearchText(text);
    const normQuery = normalizeSearchText(query);
    if (normText.includes(normQuery)) return true;
    if (editDistance(normText.slice(0, 40), normQuery) <= maxDistance) return true;
    const words = normText.split(/\s+/);
    return words.some(w => editDistance(w, normQuery) <= maxDistance);
}

function scoreMatch(ad, query, expandedTerms) {
    const fields = [ad.title, ad.description, ad.category, ad.brand, ad.city].filter(Boolean).join(' ');
    const normFields = normalizeSearchText(fields);
    let score = 0;
    const normQuery = normalizeSearchText(query);
    if (normFields.includes(normQuery)) score += 100;
    for (const term of expandedTerms) {
        const t = normalizeSearchText(term);
        if (normFields.includes(t)) score += 25;
        else if (fuzzyMatch(fields, term)) score += 10;
    }
    return score;
}

function searchAds(query, options = {}) {
    if (!query || !String(query).trim()) return { query: '', results: [], total: 0 };

    const language = options.language || 'en';
    const limit = Math.min(options.limit || 20, 100);
    const offset = options.offset || 0;

    const vocabulary = db.prepare(`
        SELECT title FROM ads WHERE status = 'active' LIMIT 500
    `).all().map(r => r.title);
    const corrected = correctSearchQuery(query, vocabulary);
    const expandedTerms = expandSynonyms(corrected, language);

    let where = `(status = 'active' OR status IS NULL) AND (is_archived IS NULL OR is_archived = 0)`;
    const params = [];
    if (options.country) { where += ' AND country = ?'; params.push(options.country); }
    if (options.city) { where += ' AND city = ?'; params.push(options.city); }
    if (options.category) { where += ' AND category = ?'; params.push(options.category); }

    const likePattern = `%${corrected}%`;
    where += ` AND (LOWER(title) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?) OR LOWER(category) LIKE LOWER(?) OR LOWER(brand) LIKE LOWER(?))`;
    params.push(likePattern, likePattern, likePattern, likePattern);

    const candidateLimit = Math.min(Math.max((offset + limit) * 5, 100), 500);
    params.push(candidateLimit);

    const ads = db.prepare(`
        SELECT * FROM ads WHERE ${where}
        ORDER BY views DESC, favorites DESC
        LIMIT ?
    `).all(...params);

    const scored = ads
        .map(ad => ({ ad, score: scoreMatch(ad, corrected, expandedTerms) }))
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score);

    const results = scored.slice(offset, offset + limit).map(x => ({
        ...x.ad,
        searchScore: x.score,
        correctedQuery: corrected !== query ? corrected : undefined
    }));

    recordSearch(query, options.userId, options.sessionId, results.length, options);
    eventTracker.trackSearch(corrected, options.userId, { results: results.length, language });

    return { query, correctedQuery: corrected, results, total: scored.length, language };
}

function getSuggestions(prefix, limit = 10) {
    if (!prefix || prefix.length < 2) return [];
    const norm = normalizeSearchText(prefix);
    const fromHistory = db.prepare(`
        SELECT DISTINCT query, COUNT(*) AS cnt FROM search_history
        WHERE deleted_at IS NULL AND query LIKE ?
        GROUP BY query ORDER BY cnt DESC LIMIT ?
    `).all(`${norm}%`, limit).map(r => ({ text: r.query, source: 'history', count: r.cnt }));

    const fromAds = db.prepare(`
        SELECT DISTINCT title FROM ads WHERE status = 'active' AND title LIKE ? LIMIT ?
    `).all(`%${prefix}%`, limit).map(r => ({ text: r.title, source: 'catalog' }));

    const fromSynonyms = db.prepare(`
        SELECT DISTINCT term AS text FROM search_synonyms WHERE term LIKE ? OR synonym LIKE ? LIMIT ?
    `).all(`${norm}%`, `${norm}%`, limit).map(r => ({ text: r.text, source: 'synonym' }));

    const seen = new Set();
    const combined = [];
    for (const s of [...fromHistory, ...fromAds, ...fromSynonyms]) {
        const key = normalizeSearchText(s.text);
        if (!seen.has(key)) { seen.add(key); combined.push(s); }
        if (combined.length >= limit) break;
    }
    return combined;
}

function recordSearch(query, userId, sessionId, resultsCount, filters = {}) {
    db.prepare(`
        INSERT INTO search_history (user_id, session_id, query, results_count, filters_json, language)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId || null, sessionId || null, query, resultsCount,
        JSON.stringify(filters), filters.language || 'en');

    db.prepare(`
        INSERT INTO recent_searches (user_id, session_id, query) VALUES (?, ?, ?)
    `).run(userId || null, sessionId || null, query);

    const keep = db.prepare(`
        SELECT id FROM recent_searches WHERE
            (user_id IS ? OR (user_id IS NULL AND ? IS NULL))
            AND (session_id IS ? OR (session_id IS NULL AND ? IS NULL))
        ORDER BY created_at DESC LIMIT 20
    `).all(userId, userId, sessionId, sessionId).map(r => r.id);
    if (keep.length >= 20) {
        db.prepare(`
            DELETE FROM recent_searches WHERE
                (user_id IS ? OR (user_id IS NULL AND ? IS NULL))
                AND id NOT IN (${keep.map(() => '?').join(',')})
        `).run(userId, userId, ...keep);
    }
}

function getRecentSearches(userId, sessionId, limit = 10) {
    return db.prepare(`
        SELECT DISTINCT query, MAX(created_at) AS last_searched FROM recent_searches
        WHERE (user_id = ? OR session_id = ?)
        GROUP BY query ORDER BY last_searched DESC LIMIT ?
    `).all(userId, sessionId, limit);
}

function getSearchHistory(userId, limit = 50) {
    return db.prepare(`
        SELECT * FROM search_history WHERE user_id = ? AND deleted_at IS NULL
        ORDER BY created_at DESC LIMIT ?
    `).all(userId, limit);
}

module.exports = {
    SUPPORTED_LANGUAGES,
    expandSynonyms,
    fuzzyMatch,
    searchAds,
    getSuggestions,
    getRecentSearches,
    getSearchHistory,
    recordSearch,
    normalizeSearchText
};
