/**
 * Tax & Compliance Engine (Phase 15.5)
 */
const { db } = require('../../db');
const { ensureSchema } = require('../localization/global-platform-schema');
const globalRegions = require('../location/global-regions');

ensureSchema();

function getTaxRules(countryCode, regionCode = null) {
    let query = 'SELECT * FROM tax_zone_rules WHERE country_code = ? AND is_active = 1';
    const params = [countryCode];
    if (regionCode) {
        query += ' AND (region_code = ? OR region_code IS NULL)';
        params.push(regionCode);
    }
    query += ' ORDER BY region_code DESC';
    return db.prepare(query).all(...params);
}

function calculateTax(amount, { countryCode, regionCode = null, isDigital = false } = {}) {
    const rules = getTaxRules(countryCode, regionCode);
    if (!rules.length) return { tax_amount: 0, tax_rate: 0, tax_type: 'none', total: Number(amount) };

    let rule = rules.find(r => r.region_code === regionCode) || rules.find(r => !r.region_code);
    if (isDigital) {
        const digitalRule = rules.find(r => r.digital_services === 1);
        if (digitalRule) rule = digitalRule;
    }
    if (!rule) return { tax_amount: 0, tax_rate: 0, tax_type: 'none', total: Number(amount) };

    const subtotal = Number(amount);
    const taxAmount = Math.round(subtotal * rule.rate * 100) / 100;
    return {
        subtotal,
        tax_amount: taxAmount,
        tax_rate: rule.rate,
        tax_type: rule.tax_type,
        country_code: countryCode,
        region_code: regionCode,
        digital_services: !!rule.digital_services,
        total: Math.round((subtotal + taxAmount) * 100) / 100,
        description: rule.description
    };
}

function calculateVAT(amount, countryCode, regionCode = null) {
    return calculateTax(amount, { countryCode, regionCode, isDigital: false });
}

function calculateSalesTax(amount, countryCode, regionCode) {
    const result = calculateTax(amount, { countryCode, regionCode });
    if (result.tax_type === 'sales_tax' || result.tax_type === 'gst') return result;
    return calculateTax(amount, { countryCode, regionCode });
}

function calculateDigitalServicesTax(amount, countryCode) {
    return calculateTax(amount, { countryCode, isDigital: true });
}

function generateTaxReport({ countryCode = null, days = 30 } = {}) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    let query = 'SELECT country_code, region_code, tax_type, rate, description FROM tax_zone_rules WHERE is_active = 1';
    const params = [];
    if (countryCode) { query += ' AND country_code = ?'; params.push(countryCode); }
    const rules = db.prepare(query).all(...params);
    return {
        generated_at: new Date().toISOString(),
        period_days: days,
        since,
        country_code: countryCode,
        rules,
        countries_covered: [...new Set(rules.map(r => r.country_code))],
        regions: globalRegions.getRegionStatistics()
    };
}

function getComplianceSummary(countryCode) {
    const rules = getTaxRules(countryCode);
    const region = globalRegions.lookupRegion(countryCode);
    return {
        country_code: countryCode,
        country_name: region?.country_name,
        tax_zones: globalRegions.getTaxZones(countryCode),
        rules,
        vat_rate: rules.find(r => r.tax_type === 'vat')?.rate || 0,
        digital_tax: rules.some(r => r.digital_services === 1)
    };
}

module.exports = {
    getTaxRules, calculateTax, calculateVAT, calculateSalesTax,
    calculateDigitalServicesTax, generateTaxReport, getComplianceSummary
};
