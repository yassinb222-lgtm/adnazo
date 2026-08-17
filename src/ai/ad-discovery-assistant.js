/**
 * Ad Discovery Assistant — Adnazo Discovery MVP (Phase 17.1)
 *
 * Rule-based NLU: converts a natural-language recovery query into the
 * structured filter object consumed by the discovery API / recovery engine.
 *
 * Example:
 *   input:  "I saw a men's black jacket ad in Nador on Facebook last week"
 *   output: {
 *     country: "Morocco",
 *     city: "Nador",
 *     category: "Fashion",
 *     gender: "Men",
 *     keyword: "black jacket",
 *     platform: "Facebook",
 *     date_range: "last_7_days"
 *   }
 *
 * This is a deterministic, dependency-free extractor (no LLM call) so the
 * MVP is entirely self-contained and testable. It is designed to be replaced
 * by an LLM-backed function-calling parser in a later phase.
 */

// City → Country resolution for the primary market. Extensible.
// Keys are canonical display names; lookup uses lowercase normalization.
const CITY_TO_COUNTRY = {
  nador: 'Morocco',
  'الناظور': 'Morocco',
  casablanca: 'Morocco',
  'الدار البيضاء': 'Morocco',
  rabat: 'Morocco',
  marrakech: 'Morocco',
  fes: 'Morocco',
  fez: 'Morocco',
  tangier: 'Morocco',
  agadir: 'Morocco',
  oujda: 'Morocco',
  paris: 'France',
  lyon: 'France',
  marseille: 'France',
  madrid: 'Spain',
  barcelona: 'Spain',
  dubai: 'UAE',
  riyadh: 'Saudi Arabia'
};

const COUNTRY_ALIASES = {
  morocco: 'Morocco',
  maroc: 'Morocco',
  'المغرب': 'Morocco',
  france: 'France',
  'فرنسا': 'France',
  spain: 'Spain',
  espagne: 'Spain',
  'إسبانيا': 'Spain',
  uae: 'UAE',
  'emirates': 'UAE',
  'الإمارات': 'UAE',
  'saudi arabia': 'Saudi Arabia',
  saudi: 'Saudi Arabia',
  'السعودية': 'Saudi Arabia',
  algeria: 'Algeria',
  'الجزائر': 'Algeria',
  tunisia: 'Tunisia',
  'تونس': 'Tunisia'
};

const PLATFORM_ALIASES = {
  facebook: 'meta',
  fb: 'meta',
  'فيسبوك': 'meta',
  meta: 'meta',
  instagram: 'meta',
  insta: 'meta',
  'إنستغرام': 'meta',
  tiktok: 'tiktok',
  'tik tok': 'tiktok',
  'تيك توك': 'tiktok',
  google: 'google',
  'google ads': 'google',
  'جوجل': 'google',
  adnazo: 'adnazo',
  'أدنازو': 'adnazo'
};

const CATEGORY_KEYWORDS = {
  Fashion: ['jacket', 'jackets', 'coat', 'shirt', 'dress', 'clothing', 'clothes', 'fashion', 'shoes', 'sneakers', 'سترة', 'معطف', 'ملابس'],
  Electronics: ['phone', 'smartphone', 'laptop', 'computer', 'tv', 'camera', 'electronic', 'gadget', 'هاتف', 'لابتوب'],
  Automotive: ['car', 'vehicle', 'motorcycle', 'truck', 'bike', 'سيارة', 'دراجة'],
  'Real Estate': ['house', 'apartment', 'property', 'villa', 'rent', 'منزل', 'شقة'],
  Beauty: ['cosmetic', 'beauty', 'makeup', 'perfume', 'skincare', 'تجميل', 'عطر'],
  Sports: ['sport', 'fitness', 'gym', 'football', 'basketball', 'رياضة'],
  Food: ['food', 'restaurant', 'coffee', 'tea', 'olive oil', 'مطعم', 'طعام'],
  'Home & Garden': ['furniture', 'home', 'garden', 'decor', 'أثاث', 'منزلية'],
  Health: ['health', 'medical', 'medicine', 'vitamin', 'صحة', 'طبي'],
  Toys: ['toy', 'toys', 'game', 'games', 'لعبة', 'ألعاب']
};

const GENDER_ALIASES = {
  men: 'Men',
  man: 'Men',
  mens: 'Men',
  "men's": 'Men',
  male: 'Men',
  gentleman: 'Men',
  رجالي: 'Men',
  رجال: 'Men',
  women: 'Women',
  woman: 'Women',
  womens: 'Women',
  "women's": 'Women',
  female: 'Women',
  ladies: 'Women',
  نسائي: 'Women',
  نساء: 'Women',
  kids: 'Kids',
  children: 'Kids',
  child: 'Kids',
  baby: 'Kids',
  أطفال: 'Kids'
};

const DATE_ALIASES = {
  'last week': 'last_7_days',
  yesterday: 'last_7_days',
  'today': 'last_7_days',
  'last month': 'last_30_days',
  'this month': 'last_30_days',
  'last 7 days': 'last_7_days',
  'last 30 days': 'last_30_days',
  'last 90 days': 'last_90_days',
  'this year': 'this_year',
  'هذا الأسبوع': 'last_7_days',
  'الأسبوع الماضي': 'last_7_days',
  'هذا الشهر': 'last_30_days'
};

function normalizeText(value) {
  return (value || '')
    .toString()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[’']/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(value) {
  return (value || '').split(/[^a-zA-Z0-9\u0600-\u06FF]+/).filter(Boolean);
}

/**
 * Extract the first platform alias present in the text.
 */
function extractPlatform(text) {
  const t = normalizeText(text);
  for (const [alias, canonical] of Object.entries(PLATFORM_ALIASES)) {
    if (t.includes(alias)) return canonical;
  }
  return null;
}

/**
 * Extract gender. Uses word-boundary-ish matching on the raw lowercased text
 * to avoid "men" matching inside "women".
 */
function extractGender(text) {
  const lower = (text || '').toLowerCase();
  const ordered = ['womens', "women's", 'women', 'woman', 'female', 'ladies',
                   'mens', "men's", 'men', 'man', 'male', 'gentleman',
                   'kids', 'children', 'child', 'baby'];
  for (const token of ordered) {
    const pattern = new RegExp(`(^|[^a-z])${token.replace(/'/g, "\\'")}([^a-z]|$)`);
    if (pattern.test(lower)) return GENDER_ALIASES[token.replace("'", '')] || GENDER_ALIASES[token] || null;
  }
  // Arabic gender words.
  if (/رجال|رجالي/.test(lower)) return 'Men';
  if (/نساء|نسائي/.test(lower)) return 'Women';
  if (/أطفال/.test(lower)) return 'Kids';
  return null;
}

/**
 * Extract a city from the raw text (longest alias match first).
 * Returns the display-cased canonical city name.
 */
function extractCity(text) {
  const lower = normalizeText(text);
  const entries = Object.keys(CITY_TO_COUNTRY).sort((a, b) => b.length - a.length);
  for (const city of entries) {
    const normCity = normalizeText(city);
    if (lower.includes(normCity)) return displayCase(city);
  }
  return null;
}

function displayCase(value) {
  const key = (value || '').toLowerCase();
  const map = {
    nador: 'Nador', casablanca: 'Casablanca', rabat: 'Rabat', marrakech: 'Marrakech',
    fes: 'Fez', fez: 'Fez', tangier: 'Tangier', agadir: 'Agadir', oujda: 'Oujda',
    paris: 'Paris', lyon: 'Lyon', marseille: 'Marseille', madrid: 'Madrid',
    barcelona: 'Barcelona', dubai: 'Dubai', riyadh: 'Riyadh'
  };
  return map[key] || value;
}

/**
 * Extract a country from the raw text.
 */
function extractCountry(text) {
  const lower = normalizeText(text);
  const entries = Object.keys(COUNTRY_ALIASES).sort((a, b) => b.length - a.length);
  for (const alias of entries) {
    if (lower.includes(normalizeText(alias))) return COUNTRY_ALIASES[alias];
  }
  return null;
}

/**
 * Extract an allowed date range preset from the raw text.
 */
function extractDateRange(text) {
  const lower = normalizeText(text);
  const entries = Object.keys(DATE_ALIASES).sort((a, b) => b.length - a.length);
  for (const phrase of entries) {
    if (lower.includes(normalizeText(phrase))) return DATE_ALIASES[phrase];
  }
  return null;
}

/**
 * Extract a category from the raw text.
 */
function extractCategory(text) {
  const lower = normalizeText(text);
  for (const [category, words] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const word of words) {
      if (lower.includes(normalizeText(word))) return category;
    }
  }
  return null;
}

/**
 * Extract the "keyword" remainder (the product descriptor such as "black jacket").
 * This is the text left after removing recognized entities and filler words.
 */
function extractKeyword(text) {
  const raw = (text || '').toLowerCase();
  let cleaned = raw;

  // Remove date phrases.
  for (const phrase of Object.keys(DATE_ALIASES)) cleaned = cleaned.replace(phrase, ' ');
  // Remove platform words.
  for (const alias of Object.keys(PLATFORM_ALIASES)) cleaned = cleaned.replace(new RegExp(`\\b${escapeRegExp(alias)}\\b`, 'g'), ' ');
  // Remove cities.
  for (const city of Object.keys(CITY_TO_COUNTRY)) cleaned = cleaned.replace(city, ' ');
  // Remove countries.
  for (const alias of Object.keys(COUNTRY_ALIASES)) cleaned = cleaned.replace(new RegExp(`\\b${escapeRegExp(alias)}\\b`, 'g'), ' ');
  // Remove gender words.
  const genderWords = ['mens', "men's", 'men', 'man', 'male', 'womens', "women's", 'women', 'woman', 'female', 'kids', 'children', 'child', 'baby'];
  for (const w of genderWords) cleaned = cleaned.replace(new RegExp(`\\b${escapeRegExp(w)}\\b`, 'g'), ' ');

  const stopWords = new Set([
    'i', 'saw', 'a', 'an', 'the', 'ad', 'advertisement', 'ads', 'advert',
    'in', 'on', 'at', 'for', 'with', 'this', 'that', 'find', 'looking', 'lost',
    'remember', 'about', 'was', 'is', 'are', 'it', 'and', 'or', 'of', 'to'
  ]);

  const tokens = tokenize(cleaned).filter((t) => t.length > 1 && !stopWords.has(t));
  return tokens.join(' ').trim() || null;
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Main entry point: parse a natural-language query into structured filters.
 */
function parseDiscoveryQuery(text) {
  const input = (text || '').toString().trim();
  const city = extractCity(input);
  const cityKey = city ? city.toLowerCase() : null;
  const country = extractCountry(input) || (cityKey ? CITY_TO_COUNTRY[cityKey] || null : null);

  const result = {
    country,
    city,
    category: extractCategory(input),
    gender: extractGender(input),
    keyword: extractKeyword(input),
    platform: extractPlatform(input),
    date_range: extractDateRange(input) || 'any'
  };

  // Normalize the exposure casing for category/gender to title format.
  if (result.gender) result.gender = capitalizeGender(result.gender);
  if (result.category) result.category = result.category;

  result.intent = result.keyword ? 'recover_ad' : 'search_ads';
  return sanitize(result);
}

function capitalizeGender(value) {
  if (!value) return value;
  const map = { men: 'Men', women: 'Women', kids: 'Kids' };
  return map[value.toLowerCase()] || value;
}

function sanitize(result) {
  const out = {};
  for (const [key, value] of Object.entries(result)) {
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  }
  return out;
}

module.exports = {
  CITY_TO_COUNTRY,
  COUNTRY_ALIASES,
  PLATFORM_ALIASES,
  CATEGORY_KEYWORDS,
  GENDER_ALIASES,
  DATE_ALIASES,
  parseDiscoveryQuery,
  extractPlatform,
  extractGender,
  extractCity,
  displayCase,
  extractCountry,
  extractDateRange,
  extractCategory,
  extractKeyword,
  normalizeText
};