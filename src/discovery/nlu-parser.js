/**
 * NLU Parser — Adnazo Discovery (Phase 17.7)
 *
 * Deterministic multilingual NLU: dictionaries + regex + token matching.
 * No external LLM. Local execution only.
 */

const {
  PLATFORMS,
  GENDERS,
  COLORS,
  CATEGORIES,
  SUBCATEGORIES,
  SUBCATEGORY_TO_CATEGORY,
  BRANDS,
  COUNTRIES,
  CITIES,
  CITY_TO_COUNTRY,
  DATE_RANGES,
  DATE_RANGE_DAYS,
  INTENT_TRIGGERS
} = require('./nlu-dictionaries');

const SCORE_WEIGHTS = {
  keyword: 0.30,
  category: 0.20,
  city: 0.15,
  country: 0.10,
  platform: 0.10,
  date: 0.10,
  gender: 0.05
};

const STOPWORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'in', 'on', 'at', 'for', 'of', 'to', 'with',
  'i', 'me', 'my', 'saw', 'seen', 'lost', 'find', 'looking', 'searching', 'recover',
  'remember', 'recall', 'ad', 'ads', 'advertisement', 'advert', 'was', 'is', 'it',
  'le', 'la', 'les', 'un', 'une', 'des', 'et', 'ou', 'dans', 'sur', 'au', 'aux',
  'je', 'j', 'ai', 'vu', 'vue', 'perdu', 'trouver', 'cherche', 'recherche', 'retrouver',
  'pub', 'publicite', 'publicité', 'annonce', 'cette', 'ce', 'cet', 'mon', 'ma', 'mes',
  'une', 'ai', 'jai',
  'في', 'على', 'من', 'الى', 'إلى', 'و', 'او', 'أو', 'انا', 'أنا', 'شفت', 'رأيت',
  'رايت', 'شاهدت', 'ضاع', 'ابحث', 'أبحث', 'عن', 'لقيت', 'وجدت', 'تذكر', 'ساعدني',
  'عايز', 'بغيت', 'كنقلب', 'اعلان', 'إعلان', 'اشهار', 'إشهار', 'كان', 'هو', 'هي',
  'التي', 'الذي', 'هذا', 'هذه', 'ذلك', 'تلك', 'لي', 'لقد', 'قد', 'ما', 'ماذا', 'ل'
]);

function normalizeText(value) {
  return (value || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/['']/g, ' ')
    .replace(/[^\p{L}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value) {
  return normalizeText(value).split(/\s+/).filter(Boolean);
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Longest phrase match in normalized text against a dictionary.
 */
function matchDictionary(normText, dict) {
  const entries = Object.entries(dict).sort((a, b) => normalizeText(b[0]).length - normalizeText(a[0]).length);
  for (const [key, value] of entries) {
    const nk = normalizeText(key);
    if (!nk) continue;
    const escaped = escapeRegExp(nk);
    const re = new RegExp(`(^|[\\s-])${escaped}($|[\\s-])`, 'u');
    if (re.test(` ${normText} `)) {
      return { key: nk, value };
    }
  }
  return null;
}

function detectIntent(text) {
  const norm = normalizeText(text);
  const words = tokenize(text);

  const recoverHits = INTENT_TRIGGERS.recover_ad.filter((t) => norm.includes(normalizeText(t)));
  const storeHits = INTENT_TRIGGERS.browse_store.filter((t) => {
    const nt = normalizeText(t);
    return words.includes(nt) || norm.includes(nt);
  });
  const categoryHits = INTENT_TRIGGERS.browse_category.filter((t) => norm.includes(normalizeText(t)));

  if (recoverHits.length > 0) return 'recover_ad';
  if (storeHits.length > 0) return 'browse_store';
  if (categoryHits.length > 0) return 'browse_category';
  return 'search_ad';
}

function buildCanonicalKeywords(entities) {
  const kws = [];
  if (entities.color) kws.push(entities.color);
  if (entities.subcategory) kws.push(entities.subcategory.toLowerCase());
  for (const kw of entities.keywords || []) {
    const canon = COLORS[kw] || COLORS[normalizeText(kw)] || kw;
    if (!kws.includes(canon)) kws.push(canon);
  }
  return kws;
}

function extractEntities(text) {
  const norm = normalizeText(text);
  const words = tokenize(text);

  const entities = {
    country: null,
    city: null,
    platform: null,
    category: null,
    subcategory: null,
    gender: null,
    brand: null,
    color: null,
    keywords: [],
    date_range: null
  };

  const platform = matchDictionary(norm, PLATFORMS);
  if (platform) entities.platform = platform.value;

  const gender = matchDictionary(norm, GENDERS);
  if (gender) entities.gender = gender.value;

  const color = matchDictionary(norm, COLORS);
  if (color) entities.color = color.value;

  const country = matchDictionary(norm, COUNTRIES);
  if (country) entities.country = country.value;

  const city = matchDictionary(norm, CITIES);
  if (city) entities.city = city.value;

  const subcategory = matchDictionary(norm, SUBCATEGORIES);
  if (subcategory) {
    entities.subcategory = subcategory.value;
    if (!entities.category) {
      entities.category = SUBCATEGORY_TO_CATEGORY[subcategory.value] || null;
    }
  }

  const category = matchDictionary(norm, CATEGORIES);
  if (category) entities.category = category.value;

  const brand = matchDictionary(norm, BRANDS);
  if (brand) entities.brand = brand.value;

  const dateRange = matchDictionary(norm, DATE_RANGES);
  if (dateRange) entities.date_range = dateRange.value;

  if (!entities.country && entities.city) {
    entities.country = CITY_TO_COUNTRY[entities.city] || null;
  }

  const matchedTokens = new Set();
  for (const dict of [PLATFORMS, GENDERS, COLORS, COUNTRIES, CITIES, CATEGORIES, SUBCATEGORIES, BRANDS, DATE_RANGES]) {
    const m = matchDictionary(norm, dict);
    if (m) {
      for (const t of m.key.split(/\s+/)) matchedTokens.add(t);
    }
  }

  const keywords = [];
  for (const w of words) {
    if (STOPWORDS.has(w)) continue;
    if (matchedTokens.has(w)) continue;
    if (w.length < 2) continue;
    keywords.push(w);
  }
  entities.keywords = [...new Set(keywords)];
  entities.keywords = buildCanonicalKeywords(entities);

  return entities;
}

/**
 * Convert a preset date_range key into structured { from, to, key } bounds.
 */
function parseDateRange(dateRange, now = Date.now()) {
  if (!dateRange || dateRange === 'any') {
    return { key: 'any', from: null, to: null, maxAgeDays: Infinity };
  }
  const days = DATE_RANGE_DAYS[dateRange];
  if (days === undefined || days === Infinity) {
    return { key: dateRange, from: null, to: null, maxAgeDays: Infinity };
  }
  const to = new Date(now);
  const from = new Date(now - days * 86400000);
  return {
    key: dateRange,
    from: from.toISOString(),
    to: to.toISOString(),
    maxAgeDays: days
  };
}

function daysBetween(value, now = Date.now()) {
  if (!value) return Infinity;
  const dt = new Date(value).getTime();
  if (Number.isNaN(dt)) return Infinity;
  return Math.abs(now - dt) / 86400000;
}

/**
 * Score a candidate ad against extracted entities.
 * Returns { recovery_score: 0..100, match_reasons: string[] }.
 */
function scoreRecovery(ad, entities) {
  const e = entities || {};
  const reasons = [];
  let score = 0;

  if (e.keywords && e.keywords.length) {
    const title = normalizeText(ad.ad_title);
    const desc = normalizeText(ad.ad_description);
    const advertiser = normalizeText(ad.advertiser_name);
    const haystack = `${title} ${desc} ${advertiser}`;
    let matched = 0;
    for (const kw of e.keywords) {
      if (haystack.includes(normalizeText(kw))) matched++;
    }
    const ratio = matched / e.keywords.length;
    const pts = ratio * SCORE_WEIGHTS.keyword * 100;
    score += pts;
    if (matched > 0) reasons.push(`keyword_match:${matched}/${e.keywords.length}`);
  }

  if (e.category) {
    const want = normalizeText(e.category);
    const cat = normalizeText(ad.category);
    const sub = normalizeText(ad.subcategory);
    if (cat === want || sub === want) {
      score += SCORE_WEIGHTS.category * 100;
      reasons.push('category_match');
    } else if (cat.includes(want) || sub.includes(want)) {
      score += SCORE_WEIGHTS.category * 100 * 0.6;
      reasons.push('category_partial');
    }
  }

  if (e.city && normalizeText(ad.city) === normalizeText(e.city)) {
    score += SCORE_WEIGHTS.city * 100;
    reasons.push('city_match');
  }

  if (e.country && normalizeText(ad.country) === normalizeText(e.country)) {
    score += SCORE_WEIGHTS.country * 100;
    reasons.push('country_match');
  }

  if (e.platform && normalizeText(ad.source_platform) === normalizeText(e.platform)) {
    score += SCORE_WEIGHTS.platform * 100;
    reasons.push('platform_match');
  }

  if (e.date_range && e.date_range !== 'any') {
    const ageDays = daysBetween(ad.publication_date);
    const maxAge = DATE_RANGE_DAYS[e.date_range] || Infinity;
    if (ageDays <= maxAge) {
      score += SCORE_WEIGHTS.date * 100;
      reasons.push('date_match');
    }
  }

  if (e.gender && e.gender !== 'All') {
    const have = normalizeText(ad.gender);
    if (have === normalizeText(e.gender)) {
      score += SCORE_WEIGHTS.gender * 100;
      reasons.push('gender_match');
    } else if (have === 'all' || !have) {
      score += SCORE_WEIGHTS.gender * 100 * 0.4;
      reasons.push('gender_neutral');
    }
  }

  return {
    recovery_score: Math.round(Math.min(100, score)),
    match_reasons: reasons
  };
}

function buildSearchQuery(entities) {
  const e = entities || {};
  const filters = [];
  const sort = ['recovery_score:desc', 'publication_timestamp:desc'];

  if (e.city) filters.push(`city = ${e.city}`);
  if (e.country) filters.push(`country = ${e.country}`);
  if (e.platform) filters.push(`platform = ${e.platform}`);
  if (e.gender && e.gender !== 'All') filters.push(`gender = ${e.gender}`);
  if (e.category) filters.push(`category = ${e.category}`);
  if (e.subcategory) filters.push(`subcategory = ${e.subcategory}`);
  if (e.brand) filters.push(`brand = ${e.brand}`);
  if (e.date_range && e.date_range !== 'any') {
    const days = DATE_RANGE_DAYS[e.date_range];
    if (days !== Infinity) {
      const fromTs = Math.floor((Date.now() - days * 86400000) / 1000);
      filters.push(`publication_timestamp >= ${fromTs}`);
    }
  }

  const q = (e.keywords || []).join(' ');

  return { q, filters, sort };
}

/**
 * Map NLU output to recovery-engine / search filter shape.
 */
function toRecoveryFilters(nluResult) {
  const e = nluResult.entities || {};
  return {
    intent: nluResult.intent,
    keyword: (e.keywords || []).join(' ') || null,
    country: e.country || null,
    city: e.city || null,
    category: e.category || null,
    subcategory: e.subcategory || null,
    gender: e.gender || null,
    brand: e.brand || null,
    platform: e.platform || null,
    date_range: e.date_range || 'any',
    color: e.color || null,
    meilisearch: nluResult.query
  };
}

function parseQuery(text) {
  const intent = detectIntent(text);
  const entities = extractEntities(text);
  const query = buildSearchQuery(entities);
  const date_bounds = entities.date_range ? parseDateRange(entities.date_range) : null;
  return { intent, entities, query, date_bounds };
}

const parseNLUQuery = parseQuery;

module.exports = {
  PLATFORMS,
  GENDERS,
  COLORS,
  CATEGORIES,
  SUBCATEGORIES,
  BRANDS,
  COUNTRIES,
  CITIES,
  CITY_TO_COUNTRY,
  DATE_RANGES,
  DATE_RANGE_DAYS,
  SCORE_WEIGHTS,
  normalizeText,
  tokenize,
  detectIntent,
  extractEntities,
  parseDateRange,
  scoreRecovery,
  buildSearchQuery,
  toRecoveryFilters,
  parseQuery,
  parseNLUQuery
};
