/**
 * Placeholder Media System
 * Provides automatic placeholder image assignment for ads and products
 * that don't have an image_url set.
 *
 * - Ads:     https://picsum.photos/800/600
 * - Products: https://picsum.photos/600/600
 */

const AD_PLACEHOLDER = 'https://picsum.photos/800/600';
const PRODUCT_PLACEHOLDER = 'https://picsum.photos/600/600';

/**
 * Check if a URL is missing or empty.
 * @param {string|null|undefined} url
 * @returns {boolean}
 */
function isEmpty(url) {
  return !url || url === '' || url === null || url === undefined || url.trim() === '';
}

/**
 * Return the ad placeholder image URL.
 * @returns {string}
 */
function getAdPlaceholder() {
  return AD_PLACEHOLDER;
}

/**
 * Return the product placeholder image URL.
 * @returns {string}
 */
function getProductPlaceholder() {
  return PRODUCT_PLACEHOLDER;
}

/**
 * Ensure an ad has an image URL; return placeholder if missing.
 * @param {string|null|undefined} url
 * @returns {string}
 */
function ensureAdImage(url) {
  return isEmpty(url) ? AD_PLACEHOLDER : url;
}

/**
 * Ensure a product has an image URL; return placeholder if missing.
 * @param {string|null|undefined} url
 * @returns {string}
 */
function ensureProductImage(url) {
  return isEmpty(url) ? PRODUCT_PLACEHOLDER : url;
}

/**
 * Process an ad object — mutates in place to guarantee image_url is set.
 * @param {object} ad
 * @returns {object} the same ad object
 */
function ensureAdMedia(ad) {
  if (ad && isEmpty(ad.image_url)) {
    ad.image_url = AD_PLACEHOLDER;
  }
  return ad;
}

/**
 * Process a product object — mutates in place to guarantee image_url is set.
 * @param {object} product
 * @returns {object} the same product object
 */
function ensureProductMedia(product) {
  if (product && isEmpty(product.image_url)) {
    product.image_url = PRODUCT_PLACEHOLDER;
  }
  return product;
}

/**
 * Process an array of ads — mutates in place.
 * @param {object[]} ads
 * @returns {object[]} the same array
 */
function ensureAdsMedia(ads) {
  if (Array.isArray(ads)) {
    ads.forEach(ensureAdMedia);
  }
  return ads;
}

/**
 * Process an array of products — mutates in place.
 * @param {object[]} products
 * @returns {object[]} the same array
 */
function ensureProductsMedia(products) {
  if (Array.isArray(products)) {
    products.forEach(ensureProductMedia);
  }
  return products;
}

module.exports = {
  AD_PLACEHOLDER,
  PRODUCT_PLACEHOLDER,
  isEmpty,
  getAdPlaceholder,
  getProductPlaceholder,
  ensureAdImage,
  ensureProductImage,
  ensureAdMedia,
  ensureProductMedia,
  ensureAdsMedia,
  ensureProductsMedia
};