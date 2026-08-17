/**
 * Currency Engine (Phase 15.5)
 * Wraps enterprise payment service with global platform extensions.
 */
const { db } = require('../../db');
const { ensureSchema } = require('../localization/global-platform-schema');
const enterprisePayments = require('../../enterprise-payment-service');
const eventTracker = require('../analytics/event-tracker');

ensureSchema();

const SUPPORTED_CURRENCIES = ['USD', 'EUR', 'MAD', 'GBP', 'CAD', 'AED', 'SAR'];

const CURRENCY_META = {
    USD: { symbol: '$', name: 'US Dollar', decimals: 2 },
    EUR: { symbol: '€', name: 'Euro', decimals: 2 },
    MAD: { symbol: 'د.م.', name: 'Moroccan Dirham', decimals: 2 },
    GBP: { symbol: '£', name: 'British Pound', decimals: 2 },
    CAD: { symbol: 'C$', name: 'Canadian Dollar', decimals: 2 },
    AED: { symbol: 'د.إ', name: 'UAE Dirham', decimals: 2 },
    SAR: { symbol: '﷼', name: 'Saudi Riyal', decimals: 2 }
};

const DEFAULT_RATES = {
    MAD: 1, USD: 0.10, EUR: 0.092, GBP: 0.079, CAD: 0.135, AED: 0.367, SAR: 0.375
};

function getSupportedCurrencies() {
    return SUPPORTED_CURRENCIES.map(code => ({
        code,
        ...CURRENCY_META[code],
        supported: true
    }));
}

function syncExchangeRates(rates = null) {
    const today = new Date().toISOString().slice(0, 10);
    const source = rates || buildRatesFromDefaults();
    const findRate = db.prepare(`
        SELECT id FROM currency_exchange_rates WHERE base_currency = ? AND target_currency = ?
    `);
    const updateRate = db.prepare(`
        UPDATE currency_exchange_rates SET rate = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `);
    const insertRate = db.prepare(`
        INSERT INTO currency_exchange_rates (base_currency, target_currency, rate, updated_at)
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    `);
    const upsertHist = db.prepare(`
        INSERT INTO currency_rate_history (base_currency, target_currency, rate, rate_date, source)
        VALUES (?, ?, ?, ?, 'sync')
        ON CONFLICT(base_currency, target_currency, rate_date) DO UPDATE SET rate = excluded.rate
    `);
    let count = 0;
    for (const [base, targets] of Object.entries(source)) {
        for (const [target, rate] of Object.entries(targets)) {
            if (base === target) continue;
            const existing = findRate.get(base, target);
            if (existing) updateRate.run(rate, existing.id);
            else insertRate.run(base, target, rate);
            try { upsertHist.run(base, target, rate, today); } catch (_) {}
            count++;
        }
    }
    return { synced: count, date: today };
}

function buildRatesFromDefaults() {
    const base = 'MAD';
    const rates = { [base]: {} };
    for (const [code, rate] of Object.entries(DEFAULT_RATES)) {
        if (code !== base) rates[base][code] = rate;
    }
    rates.USD = { EUR: 0.92, GBP: 0.79, MAD: 10.0, CAD: 1.35, AED: 3.67, SAR: 3.75 };
    rates.EUR = { USD: 1.09, GBP: 0.86, MAD: 10.87 };
    return rates;
}

function convert(amount, fromCurrency, toCurrency) {
    const from = fromCurrency.toUpperCase();
    const to = toCurrency.toUpperCase();
    if (!SUPPORTED_CURRENCIES.includes(from) || !SUPPORTED_CURRENCIES.includes(to)) {
        throw new Error(`Unsupported currency. Supported: ${SUPPORTED_CURRENCIES.join(', ')}`);
    }
    if (from === to) return { amount: Number(amount), from, to, rate: 1 };
    try {
        const converted = enterprisePayments.convertCurrency(amount, from, to);
        eventTracker.trackCurrencyUsage(to, null, { from, amount, converted });
        return {
            amount: Math.round(converted * 100) / 100,
            from, to,
            rate: Math.round((converted / Number(amount)) * 10000) / 10000
        };
    } catch (_) {
        const madAmount = from === 'MAD' ? Number(amount) : Number(amount) / (DEFAULT_RATES[from] || 1);
        const result = madAmount * (DEFAULT_RATES[to] || 1);
        return { amount: Math.round(result * 100) / 100, from, to, rate: DEFAULT_RATES[to] || 1 };
    }
}

function getExchangeRates() {
    try {
        const rows = enterprisePayments.getExchangeRates();
        if (rows.length) return rows;
    } catch (_) {}
    return db.prepare('SELECT * FROM currency_exchange_rates ORDER BY base_currency, target_currency').all();
}

function getHistoricalRates(baseCurrency, targetCurrency, days = 30) {
    const since = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    return db.prepare(`
        SELECT * FROM currency_rate_history
        WHERE base_currency = ? AND target_currency = ? AND rate_date >= ?
        ORDER BY rate_date DESC
    `).all(baseCurrency, targetCurrency, since);
}

function setSellerBaseCurrency(userId, currency) {
    if (!SUPPORTED_CURRENCIES.includes(currency)) throw new Error(`Unsupported currency: ${currency}`);
    db.prepare(`
        INSERT INTO seller_currency_prefs (user_id, base_currency, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(user_id) DO UPDATE SET base_currency = excluded.base_currency, updated_at = CURRENT_TIMESTAMP
    `).run(userId, currency);
    return getSellerBaseCurrency(userId);
}

function getSellerBaseCurrency(userId) {
    const row = db.prepare('SELECT base_currency FROM seller_currency_prefs WHERE user_id = ?').get(userId);
    return row?.base_currency || 'MAD';
}

function getBuyerDisplayCurrency(userId, countryCode = null) {
    const map = { MA: 'MAD', US: 'USD', GB: 'GBP', FR: 'EUR', DE: 'EUR', ES: 'EUR', CA: 'CAD', AE: 'AED', SA: 'SAR' };
    if (countryCode && map[countryCode]) return map[countryCode];
    if (userId) {
        const prefs = db.prepare('SELECT display_currencies FROM seller_currency_prefs WHERE user_id = ?').get(userId);
        if (prefs?.display_currencies) {
            try {
                const parsed = JSON.parse(prefs.display_currencies);
                if (parsed.display) return parsed.display;
            } catch (_) {}
        }
    }
    return 'MAD';
}

function formatCurrency(amount, currency, locale = 'en') {
    const meta = CURRENCY_META[currency] || { symbol: currency, decimals: 2 };
    const formatted = Number(amount).toFixed(meta.decimals);
    if (currency === 'MAD') return `${formatted} ${meta.symbol}`;
    return `${meta.symbol}${formatted}`;
}

module.exports = {
    SUPPORTED_CURRENCIES, CURRENCY_META,
    getSupportedCurrencies, syncExchangeRates, convert, getExchangeRates,
    getHistoricalRates, setSellerBaseCurrency, getSellerBaseCurrency,
    getBuyerDisplayCurrency, formatCurrency
};
