/**
 * Ad Recovery Engine — Adnazo Discovery MVP (Phase 17.1)
 *
 * Given structured inputs (country, city, category, gender, keyword,
 * date_range, platform), score candidate advertisements and return the
 * best matches using:
 *   - fuzzy matching (normalized Levenshtein)
 *   - keyword matching
 *   - category matching
 *   - date scoring
 *
 * This module is pure (no DB access) so it can be tested exhaustively and
 * reused by the API layer which feeds it candidate rows from ad_index.
 */

const DATE_RANGES = {
  last_7_days: 7,
  last_30_days: 30,
  last_90_days: 90,
  this_year: 365,
  any: Infinity
};

function normalizeText(value) {
  return (value || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}']+/gu, ' ')
    .trim();
}

function tokenize(value) {
  return normalizeText(value).split(/\s+/).filter(Boolean);
}

/**
 * Levenshtein distance between two normalized strings.
 */
function editDistance(a, b) {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (left === right) return 0;
  if (!left.length) return right.length;
  if (!right.length) return left.length;

  const prev = new Array(right.length + 1).fill(0).map((_, i) => i);
  const curr = new Array(right.length + 1).fill(0);

  for (let i = 1; i <= left.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= right.length; j++) prev[j] = curr[j];
  }
  return prev[right.length];
}

/**
 * Similarity in [0, 1]. 1 = identical.
 */
function fuzzySimilarity(a, b) {
  const left = normalizeText(a);
  const right = normalizeText(b);
  if (!left && !right) return 1;
  if (!left || !right) return 0;
  const distance = editDistance(left, right);
  const maxLen = Math.max(left.length, right.length);
  return 1 - distance / maxLen;
}

/**
 * Number of days between a date and now (absolute). Returns Infinity when
 * the date is missing or unparseable (so it is never boosted as "recent").
 */
function daysBetween(value, now = Date.now()) {
  if (!value) return Infinity;
  const dt = value instanceof Date ? value.getTime() : new Date(value).getTime();
  if (Number.isNaN(dt)) return Infinity;
  return Math.abs(now - dt) / (1000 * 60 * 60 * 24);
}

/**
 * Date-range selector returns the maximum allowed age in days.
 * Accepts {from,to} objects or a Duration-ish string, or a preset key.
 */
function parseDateRange(dateRange, now = Date.now()) {
  if (!dateRange) return { key: 'any', maxAgeDays: Infinity, from: null, to: null };

  if (typeof dateRange === 'string') {
    const key = normalizeText(dateRange).replace(/\s+/g, '_');
    if (DATE_RANGES[key] !== undefined) {
      const maxAgeDays = DATE_RANGES[key];
      const to = maxAgeDays === Infinity ? null : new Date(now);
      const from = maxAgeDays === Infinity ? null : new Date(now - maxAgeDays * 86400000);
      return { key, maxAgeDays, from: from ? from.toISOString() : null, to: to ? to.toISOString() : null };
    }
    // Unknown string -> any.
    return { key: 'any', maxAgeDays: Infinity, from: null, to: null };
  }

  if (typeof dateRange === 'object') {
    const from = dateRange.from ? new Date(dateRange.from) : null;
    const to = dateRange.to ? new Date(dateRange.to) : null;
    const fromMs = from && !Number.isNaN(from.getTime()) ? from.getTime() : null;
    const toMs = to && !Number.isNaN(to.getTime()) ? to.getTime() : null;
    const maxAgeDays = fromMs ? Math.max(0, (now - fromMs) / 86400000) : Infinity;
    return {
      key: 'custom',
      maxAgeDays,
      from: fromMs ? from.toISOString() : null,
      to: toMs ? to.toISOString() : null
    };
  }

  return { key: 'any', maxAgeDays: Infinity, from: null, to: null };
}

/**
 * Score a single candidate ad against a recovery query.
 * Returns a number (higher = better match). No hard threshold here;
 * ranking is the caller's concern.
 */
function scoreAd(ad, query) {
  const q = query || {};
  let score = 0;
  const reasons = [];

  const keyword = tokenize(q.keyword);
  const title = normalizeText(ad.ad_title);
  const desc = normalizeText(ad.ad_description);
  const advertiser = normalizeText(ad.advertiser_name);

  // ===== Keyword matching =====
  if (keyword.length) {
    for (const term of keyword) {
      if (title === term) {
        score += 30;
        reasons.push(`exact_title:${term}`);
      } else if (title.startsWith(term)) {
        score += 20;
        reasons.push(`prefix_title:${term}`);
      } else if (title.includes(term)) {
        score += 14;
        reasons.push(`contains_title:${term}`);
      } else if (desc.includes(term)) {
        score += 8;
        reasons.push(`contains_desc:${term}`);
      } else if (advertiser.includes(term)) {
        score += 6;
        reasons.push(`contains_advertiser:${term}`);
      }
    }
  }

  // ===== Fuzzy matching (title + description) =====
  // Only reward meaningful similarity (>= 0.5) to avoid noise from
  // dissimilar titles ("unrelated" vs "black jacket").
  if (keyword.length) {
    const fullQuery = keyword.join(' ');
    const titleSim = fuzzySimilarity(title, fullQuery);
    const descSim = fuzzySimilarity(desc, fullQuery);
    if (titleSim >= 0.5) {
      score += Math.round(titleSim * 25);
      reasons.push(`fuzzy_title:${titleSim.toFixed(2)}`);
    }
    if (descSim >= 0.5) {
      score += Math.round(descSim * 10);
      reasons.push(`fuzzy_desc:${descSim.toFixed(2)}`);
    }
  }

  // ===== Category matching =====
  if (q.category) {
    const want = normalizeText(q.category);
    const haveCat = normalizeText(ad.category);
    const haveSub = normalizeText(ad.subcategory);
    if (haveCat === want) { score += 30; reasons.push('category_exact'); }
    else if (haveSub === want) { score += 26; reasons.push('subcategory_exact'); }
    else if (haveCat.includes(want) || haveSub.includes(want)) {
      score += 14;
      reasons.push('category_partial');
    } else if (fuzzySimilarity(haveCat, want) > 0.75 || fuzzySimilarity(haveSub, want) > 0.75) {
      score += 8;
      reasons.push('category_fuzzy');
    }
  }

  // ===== Location matching =====
  if (q.country && normalizeText(ad.country) === normalizeText(q.country)) {
    score += 15;
    reasons.push('country_match');
  }
  if (q.city && normalizeText(ad.city) === normalizeText(q.city)) {
    score += 25;
    reasons.push('city_match');
  }

  // ===== Gender matching =====
  if (q.gender && q.gender !== 'all') {
    const want = normalizeText(q.gender);
    const have = normalizeText(ad.gender);
    if (have === want) { score += 12; reasons.push('gender_match'); }
    else if (have === 'all' || !have) { score += 2; reasons.push('gender_neutral'); }
  }

  // ===== Platform matching =====
  if (q.platform && normalizeText(ad.source_platform) === normalizeText(q.platform)) {
    score += 18;
    reasons.push('platform_match');
  }

  // ===== Date scoring =====
  const range = parseDateRange(q.date_range);
  const ageDays = daysBetween(ad.publication_date);
  if (range.maxAgeDays !== Infinity && ageDays <= range.maxAgeDays) {
    score += 15;
    reasons.push('within_date_range');
    // Recency bonus within the window (capped).
    const freshness = Math.max(0, 1 - ageDays / Math.max(1, range.maxAgeDays));
    score += Math.round(freshness * 10);
    reasons.push(`freshness:${freshness.toFixed(2)}`);
  }

  return { ad, score, reasons };
}

/**
 * Rank a list of candidate ads; returns sorted array of { ad, score, reasons }.
 */
function recover(ads, query, limit = 20) {
  if (!ads || ads.length === 0) return [];
  const scored = (ads || []).map((ad) => scoreAd(ad, query));
  const n = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);
  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, n);
}

module.exports = {
  DATE_RANGES,
  normalizeText,
  tokenize,
  editDistance,
  fuzzySimilarity,
  daysBetween,
  parseDateRange,
  scoreAd,
  recover
};