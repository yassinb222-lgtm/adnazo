function normalizeSearchQuery(value) {
  return (value || '').toString().trim().toLowerCase();
}

function buildSearchTerms(query) {
  const normalized = normalizeSearchQuery(query);
  return normalized.split(/\s+/).filter(Boolean);
}

function normalizeSearchText(value) {
  return normalizeSearchQuery(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

function editDistance(left, right) {
  const source = normalizeSearchText(left);
  const target = normalizeSearchText(right);
  const row = Array.from({ length: target.length + 1 }, (_, index) => index);

  for (let sourceIndex = 1; sourceIndex <= source.length; sourceIndex += 1) {
    let previous = row[0];
    row[0] = sourceIndex;
    for (let targetIndex = 1; targetIndex <= target.length; targetIndex += 1) {
      const current = row[targetIndex];
      row[targetIndex] = Math.min(
        row[targetIndex] + 1,
        row[targetIndex - 1] + 1,
        previous + (source[sourceIndex - 1] === target[targetIndex - 1] ? 0 : 1)
      );
      previous = current;
    }
  }
  return row[target.length];
}

function correctSearchQuery(query, vocabulary) {
  const terms = buildSearchTerms(query);
  if (!terms.length) return '';

  const words = [...new Set((vocabulary || [])
    .flatMap((value) => normalizeSearchText(value).split(/[^\p{L}\p{N}]+/u))
    .filter((word) => word.length > 2))];

  return terms.map((term) => {
    const normalizedTerm = normalizeSearchText(term);
    if (words.includes(normalizedTerm)) return term;
    const closest = words.reduce((best, word) => {
      const distance = editDistance(normalizedTerm, word);
      return distance < best.distance ? { word, distance } : best;
    }, { word: term, distance: Infinity });
    const maximumDistance = Math.max(1, Math.floor(normalizedTerm.length * 0.34));
    return closest.distance <= maximumDistance ? closest.word : term;
  }).join(' ');
}

function scoreSearchResult(item, query, fields, popularity = 0) {
  const normalizedQuery = normalizeSearchText(query);
  const terms = buildSearchTerms(normalizedQuery).map(normalizeSearchText);
  if (!terms.length) return popularity;

  const values = fields.map((field) => normalizeSearchText(item[field] || ''));
  const primary = values[0] || '';
  let score = primary === normalizedQuery ? 100 : primary.startsWith(normalizedQuery) ? 60 : 0;
  for (const term of terms) {
    if (primary.includes(term)) score += 20;
    values.slice(1).forEach((value) => { if (value.includes(term)) score += 8; });
  }
  return score + Math.min(Number(popularity) || 0, 30);
}

function scoreAdMatch(ad, query) {
  const terms = buildSearchTerms(query);
  if (!terms.length) return 0;

  const haystack = [
    ad.title || '',
    ad.product_name || '',
    ad.brand || '',
    ad.description || '',
    ad.country || '',
    ad.city || '',
    ad.category || '',
    ad.platform || '',
    ad.website_link || ''
  ].join(' ').toLowerCase();

  return terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
}

function getSimilarAds(ads, currentAd, limit = 4) {
  if (!currentAd) return [];
  const scored = ads
    .filter((ad) => ad.id !== currentAd.id)
    .map((ad) => ({
      ad,
      score: [
        ad.platform === currentAd.platform ? 2 : 0,
        ad.category === currentAd.category ? 2 : 0,
        ad.country === currentAd.country ? 1 : 0,
        ad.city === currentAd.city ? 1 : 0,
        (ad.description || '').toLowerCase().includes((currentAd.description || '').toLowerCase().slice(0, 20)) ? 1 : 0
      ].reduce((sum, value) => sum + value, 0)
    }))
    .sort((left, right) => right.score - left.score);

  return scored.slice(0, limit).map((entry) => entry.ad);
}

function buildSuggestions(ads, query) {
  const terms = buildSearchTerms(query);
  if (!terms.length) return [];

  return ads
    .filter((ad) => terms.some((term) => (ad.title || '').toLowerCase().includes(term) || (ad.description || '').toLowerCase().includes(term)))
    .slice(0, 8)
    .map((ad) => ad.title);
}

// ===== Product Discovery Engine utilities =====

function scoreProductMatch(product, query) {
  const terms = buildSearchTerms(query);
  if (!terms.length) return 0;

  const haystack = [
    product.name || '',
    product.brand || '',
    product.category || '',
    product.platform || '',
    product.country || '',
    product.city || '',
    product.description || '',
    product.website_url || ''
  ].join(' ').toLowerCase();

  return terms.reduce((score, term) => score + (haystack.includes(term) ? 1 : 0), 0);
}

function getSimilarProducts(products, currentProduct, limit = 4) {
  if (!currentProduct) return [];
  const scored = products
    .filter((product) => product.id !== currentProduct.id)
    .map((product) => ({
      product,
      score: [
        product.platform === currentProduct.platform ? 2 : 0,
        product.category === currentProduct.category ? 2 : 0,
        product.brand === currentProduct.brand ? 2 : 0,
        product.country === currentProduct.country ? 1 : 0,
        product.city === currentProduct.city ? 1 : 0,
        (product.description || '').toLowerCase().includes((currentProduct.description || '').toLowerCase().slice(0, 20)) ? 1 : 0
      ].reduce((sum, value) => sum + value, 0)
    }))
    .sort((left, right) => right.score - left.score);

  return scored.slice(0, limit).map((entry) => entry.product);
}

function getTrendingProducts(products, viewCounts, limit = 8) {
  return products
    .map((product) => ({
      product,
      views: viewCounts[product.id] || 0
    }))
    .sort((left, right) => right.views - left.views || Number(right.product.favorites || 0) - Number(left.product.favorites || 0))
    .slice(0, limit)
    .map((entry) => entry.product);
}

function getRelatedAds(ads, product, limit = 6) {
  if (!product) return [];
  const scored = ads
    .filter((ad) => ad.id !== product.ad_id)
    .map((ad) => ({
      ad,
      score: [
        ad.brand === product.brand ? 3 : 0,
        ad.category === product.category ? 2 : 0,
        ad.platform === product.platform ? 1 : 0,
        ad.country === product.country ? 1 : 0,
        ad.city === product.city ? 1 : 0,
        (ad.product_name || '').toLowerCase().includes((product.name || '').toLowerCase().slice(0, 15)) ? 2 : 0
      ].reduce((sum, value) => sum + value, 0)
    }))
    .sort((left, right) => right.score - left.score);

  return scored.slice(0, limit).map((entry) => entry.ad);
}

// ===== Recommendation Engine utilities =====

/**
 * Score similarity between two ads based on shared attributes.
 * Higher score = more similar.
 */
function scoreAdSimilarity(adA, adB) {
  if (!adA || !adB || adA.id === adB.id) return 0;

  const weights = {
    brand: 3,
    category: 2,
    platform: 2,
    country: 1,
    city: 1,
    product_name: 2
  };

  let score = 0;

  if (adA.brand && adB.brand && adA.brand.toLowerCase() === adB.brand.toLowerCase()) {
    score += weights.brand;
  }
  if (adA.category && adB.category && adA.category.toLowerCase() === adB.category.toLowerCase()) {
    score += weights.category;
  }
  if (adA.platform && adB.platform && adA.platform.toLowerCase() === adB.platform.toLowerCase()) {
    score += weights.platform;
  }
  if (adA.country && adB.country && adA.country.toLowerCase() === adB.country.toLowerCase()) {
    score += weights.country;
  }
  if (adA.city && adB.city && adA.city.toLowerCase() === adB.city.toLowerCase()) {
    score += weights.city;
  }
  if (adA.product_name && adB.product_name &&
      adA.product_name.toLowerCase().includes(adB.product_name.toLowerCase().slice(0, 15))) {
    score += weights.product_name;
  }

  return score;
}

/**
 * Score similarity between two products based on shared attributes.
 * Works with the actual products table schema (brand_id, category, name, description).
 */
function scoreProductSimilarity(productA, productB) {
  if (!productA || !productB || productA.id === productB.id) return 0;

  const weights = {
    brand_id: 3,
    category: 2,
    name: 2,
    description: 1
  };

  let score = 0;

  if (productA.brand_id && productB.brand_id && productA.brand_id === productB.brand_id) {
    score += weights.brand_id;
  }
  if (productA.category && productB.category &&
      productA.category.toLowerCase() === productB.category.toLowerCase()) {
    score += weights.category;
  }
  if (productA.name && productB.name &&
      productA.name.toLowerCase().includes(productB.name.toLowerCase().slice(0, 15))) {
    score += weights.name;
  }
  if (productA.description && productB.description &&
      productA.description.toLowerCase().includes(productB.description.toLowerCase().slice(0, 20))) {
    score += weights.description;
  }

  return score;
}

/**
 * Get similar ads for a given ad using attribute-based scoring.
 */
function getSimilarAdsByScore(ads, currentAd, limit = 6) {
  if (!currentAd) return [];

  const scored = ads
    .filter((ad) => ad.id !== currentAd.id)
    .map((ad) => ({
      ad,
      score: scoreAdSimilarity(currentAd, ad)
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score);

  return scored.slice(0, limit).map((entry) => entry.ad);
}

/**
 * Get similar products for a given product using attribute-based scoring.
 */
function getSimilarProductsByScore(products, currentProduct, limit = 6) {
  if (!currentProduct) return [];

  const scored = products
    .filter((product) => product.id !== currentProduct.id)
    .map((product) => ({
      product,
      score: scoreProductSimilarity(currentProduct, product)
    }))
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score);

  return scored.slice(0, limit).map((entry) => entry.product);
}

/**
 * Get brands related to a given product based on shared categories.
 * Returns brands that have products in the same category as the current product.
 */
function getRelatedBrands(brands, products, currentProduct, limit = 6) {
  if (!currentProduct || !currentProduct.category) return [];

  const relatedBrandIds = new Set();

  products.forEach((product) => {
    if (product.id !== currentProduct.id &&
        product.category &&
        product.category.toLowerCase() === currentProduct.category.toLowerCase() &&
        product.brand_id) {
      relatedBrandIds.add(product.brand_id);
    }
  });

  return brands
    .filter((brand) => relatedBrandIds.has(brand.id))
    .slice(0, limit);
}

/**
 * Get trending ads based on view counts and engagement metrics.
 */
function getTrendingAds(ads, viewCounts, limit = 8) {
  return ads
    .filter((ad) => ad.status === 'active' && !ad.is_archived)
    .map((ad) => ({
      ad,
      views: viewCounts[ad.id] || 0,
      engagement: Number(ad.favorites || 0) + Number(ad.shares || 0) + Number(ad.clicks || 0)
    }))
    .sort((left, right) => {
      const leftScore = left.views * 2 + left.engagement;
      const rightScore = right.views * 2 + right.engagement;
      return rightScore - leftScore || Number(right.ad.created_at || 0) - Number(left.ad.created_at || 0);
    })
    .slice(0, limit)
    .map((entry) => entry.ad);
}

/**
 * Get personalized recommendations for a user based on their viewing history.
 * Uses collaborative filtering: finds items similar to what the user has viewed.
 */
function getPersonalizedRecommendations(allItems, userViewedItems, limit = 8) {
  if (!userViewedItems || userViewedItems.length === 0) {
    return [];
  }

  const viewedIds = new Set(userViewedItems.map((item) => item.id));

  const scored = allItems
    .filter((item) => !viewedIds.has(item.id))
    .map((item) => {
      let totalScore = 0;
      userViewedItems.forEach((viewed) => {
        if (item.category && viewed.category &&
            item.category.toLowerCase() === viewed.category.toLowerCase()) {
          totalScore += 3;
        }
        if (item.brand_id && viewed.brand_id && item.brand_id === viewed.brand_id) {
          totalScore += 3;
        }
        if (item.brand && viewed.brand &&
            item.brand.toLowerCase() === viewed.brand.toLowerCase()) {
          totalScore += 3;
        }
        if (item.platform && viewed.platform &&
            item.platform.toLowerCase() === viewed.platform.toLowerCase()) {
          totalScore += 1;
        }
        if (item.country && viewed.country &&
            item.country.toLowerCase() === viewed.country.toLowerCase()) {
          totalScore += 1;
        }
      });
      return { item, score: totalScore };
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score);

  return scored.slice(0, limit).map((entry) => entry.item);
}

/**
 * Get recently viewed items for a user, deduplicated and ordered by recency.
 */
function getRecentlyViewedItems(viewedItems, limit = 10) {
  if (!viewedItems || viewedItems.length === 0) return [];

  const seen = new Set();
  const unique = [];

  for (const item of viewedItems) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      unique.push(item);
    }
    if (unique.length >= limit) break;
  }

  return unique;
}

// ===== General Utility Functions =====

/**
 * Calculate percentage growth between current and previous values.
 * @param {number} current - The current value
 * @param {number} previous - The previous value
 * @returns {number} Growth percentage with 2 decimal places
 */
function calculateGrowth(current, previous) {
  if (previous === 0) return 100;
  return parseFloat((((current - previous) / previous) * 100).toFixed(2));
}

module.exports = {
  normalizeSearchQuery,
  normalizeSearchText,
  buildSearchTerms,
  editDistance,
  correctSearchQuery,
  scoreSearchResult,
  scoreAdMatch,
  getSimilarAds,
  buildSuggestions,
  scoreProductMatch,
  getSimilarProducts,
  getTrendingProducts,
  getRelatedAds,
  // Recommendation Engine
  scoreAdSimilarity,
  scoreProductSimilarity,
  getSimilarAdsByScore,
  getSimilarProductsByScore,
  getRelatedBrands,
  getTrendingAds,
  getPersonalizedRecommendations,
  getRecentlyViewedItems,
  // General Utilities
  calculateGrowth
};
