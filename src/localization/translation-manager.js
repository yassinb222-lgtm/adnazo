/**
 * Translation Manager (Phase 15.5)
 */
const { db } = require('../../db');
const { ensureSchema } = require('./global-platform-schema');

ensureSchema();

function upsertTranslation(namespace, key, locale, value) {
    const existing = db.prepare(`
        SELECT * FROM translation_strings
        WHERE namespace = ? AND translation_key = ? AND locale = ?
    `).get(namespace, key, locale);

    if (existing) {
        const newVersion = (existing.version || 1) + 1;
        db.prepare(`
            UPDATE translation_strings SET value = ?, version = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(value, newVersion, existing.id);
        db.prepare(`
            INSERT INTO translation_versions (translation_id, version, value) VALUES (?, ?, ?)
        `).run(existing.id, newVersion, value);
        return getTranslationRecord(existing.id);
    }

    const result = db.prepare(`
        INSERT INTO translation_strings (namespace, translation_key, locale, value, version)
        VALUES (?, ?, ?, ?, 1)
    `).run(namespace, key, locale, value);
    const id = result.lastInsertRowid;
    db.prepare(`INSERT INTO translation_versions (translation_id, version, value) VALUES (?, 1, ?)`).run(id, value);
    return getTranslationRecord(id);
}

function getTranslationRecord(id) {
    return db.prepare('SELECT * FROM translation_strings WHERE id = ?').get(id);
}

function getTranslation(key, locale, namespace = 'app') {
    const row = db.prepare(`
        SELECT value FROM translation_strings
        WHERE namespace = ? AND translation_key = ? AND locale = ? AND is_active = 1
    `).get(namespace, key, locale);
    return row?.value || null;
}

function getAllForLocale(locale, namespace = 'app') {
    const rows = db.prepare(`
        SELECT translation_key, value FROM translation_strings
        WHERE namespace = ? AND locale = ? AND is_active = 1
    `).all(namespace, locale);
    const out = {};
    for (const r of rows) out[r.translation_key] = r.value;
    return out;
}

function getVersionHistory(translationId) {
    return db.prepare(`
        SELECT * FROM translation_versions WHERE translation_id = ? ORDER BY version DESC
    `).all(translationId);
}

function findMissingTranslations(sourceLocale = 'en', targetLocales = ['ar', 'fr', 'es', 'de']) {
    const sourceKeys = db.prepare(`
        SELECT DISTINCT translation_key FROM translation_strings WHERE locale = ? AND is_active = 1
    `).all(sourceLocale).map(r => r.translation_key);

    const legacyKeys = Object.keys(require('../translations').translations || {});
    const allKeys = [...new Set([...sourceKeys, ...legacyKeys])];
    const missing = [];

    for (const key of allKeys) {
        for (const locale of targetLocales) {
            const val = getTranslation(key, locale) || require('../translations').t(key, locale);
            if (!val || val === key) {
                missing.push({ key, locale, source: sourceLocale });
            }
        }
    }
    return missing;
}

function autoFallback(key, locale, fallbackChain = ['ar', 'en']) {
    for (const fb of fallbackChain) {
        const val = getTranslation(key, fb) || require('../translations').t(key, fb);
        if (val && val !== key) return val;
    }
    return key;
}

function listTranslations({ locale = null, namespace = 'app', limit = 100 } = {}) {
    let query = 'SELECT * FROM translation_strings WHERE namespace = ? AND is_active = 1';
    const params = [namespace];
    if (locale) { query += ' AND locale = ?'; params.push(locale); }
    query += ' ORDER BY translation_key LIMIT ?';
    params.push(limit);
    return db.prepare(query).all(...params);
}

module.exports = {
    upsertTranslation, getTranslation, getAllForLocale, getVersionHistory,
    findMissingTranslations, autoFallback, listTranslations, getTranslationRecord
};
