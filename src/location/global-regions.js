/**
 * Country & Region Platform (Phase 15.5)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../localization/global-platform-schema');

ensureSchema();

const CONTINENTS = ['Africa', 'Europe', 'Middle East', 'North America'];

function getCountries({ continent = null, activeOnly = true } = {}) {
    let query = `
        SELECT DISTINCT country_code, country_name, continent
        FROM global_regions WHERE 1=1
    `;
    const params = [];
    if (activeOnly) { query += ' AND is_active = 1'; }
    if (continent) { query += ' AND continent = ?'; params.push(continent); }
    query += ' ORDER BY country_name';
    return db.prepare(query).all(...params);
}

function getStates(countryCode) {
    return db.prepare(`
        SELECT DISTINCT state_code, state_name FROM global_regions
        WHERE country_code = ? AND state_code IS NOT NULL AND is_active = 1
        ORDER BY state_name
    `).all(countryCode);
}

function getCities(countryCode, stateCode = null) {
    let query = `
        SELECT DISTINCT city_name, timezone, tax_zone FROM global_regions
        WHERE country_code = ? AND city_name IS NOT NULL AND is_active = 1
    `;
    const params = [countryCode];
    if (stateCode) { query += ' AND state_code = ?'; params.push(stateCode); }
    query += ' ORDER BY city_name';
    return db.prepare(query).all(...params);
}

function getTimezones(countryCode) {
    return db.prepare(`
        SELECT DISTINCT timezone FROM global_regions
        WHERE country_code = ? AND timezone IS NOT NULL AND is_active = 1
    `).all(countryCode).map(r => r.timezone);
}

function getTaxZones(countryCode) {
    return db.prepare(`
        SELECT DISTINCT tax_zone FROM global_regions
        WHERE country_code = ? AND tax_zone IS NOT NULL AND is_active = 1
    `).all(countryCode).map(r => r.tax_zone);
}

function getRegionsByContinent(continent) {
    return db.prepare(`
        SELECT * FROM global_regions WHERE continent = ? AND is_active = 1 ORDER BY country_name, city_name
    `).all(continent);
}

function getContinents() {
    return CONTINENTS.map(name => ({
        name,
        countries: db.prepare(`
            SELECT COUNT(DISTINCT country_code) AS c FROM global_regions WHERE continent = ? AND is_active = 1
        `).get(name).c
    }));
}

function lookupRegion(countryCode, cityName = null) {
    if (cityName) {
        return db.prepare(`
            SELECT * FROM global_regions WHERE country_code = ? AND city_name = ? AND is_active = 1 LIMIT 1
        `).get(countryCode, cityName);
    }
    return db.prepare(`
        SELECT * FROM global_regions WHERE country_code = ? AND is_active = 1 LIMIT 1
    `).get(countryCode);
}

function getRegionStatistics() {
    return {
        continents: getContinents(),
        total_countries: db.prepare('SELECT COUNT(DISTINCT country_code) AS c FROM global_regions WHERE is_active = 1').get().c,
        total_cities: db.prepare('SELECT COUNT(DISTINCT city_name) AS c FROM global_regions WHERE is_active = 1').get().c,
        by_continent: CONTINENTS.map(c => ({
            continent: c,
            regions: db.prepare('SELECT COUNT(*) AS c FROM global_regions WHERE continent = ?').get(c).c
        }))
    };
}

module.exports = {
    CONTINENTS, getCountries, getStates, getCities, getTimezones,
    getTaxZones, getRegionsByContinent, getContinents, lookupRegion, getRegionStatistics
};
