/**
 * Premium Advertiser Badge System
 * Displays a premium badge for BUSINESS plan advertisers
 * on advertiser profiles, brand profiles, ad cards, and search results.
 */

const PREMIUM_BADGE_HTML = `
  <span class="premium-badge" title="معلن مميز">
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2l2.4 7.2H22l-6 4.6 2.3 7.2-6.3-4.5-6.3 4.5 2.3-7.2-6-4.6h7.6z"/>
    </svg>
    <span>مميز</span>
  </span>
`;

const PREMIUM_BADGE_CSS = `
  .premium-badge {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    background: linear-gradient(135deg, #f59e0b, #e94560);
    color: #fff;
    font-size: 0.65rem;
    font-weight: 700;
    padding: 2px 8px;
    border-radius: 12px;
    margin-left: 4px;
    vertical-align: middle;
    box-shadow: 0 2px 6px rgba(233, 69, 96, 0.3);
  }
  .premium-badge svg {
    width: 10px;
    height: 10px;
  }
`;

/**
 * Check if a plan name qualifies for premium badge.
 * @param {string} planName
 * @returns {boolean}
 */
function hasPremiumBadge(planName) {
  return planName === 'Enterprise' || planName === 'Professional';
}

/**
 * Get premium badge HTML for a plan.
 * @param {string} planName
 * @returns {string} empty string if not premium
 */
function getPremiumBadge(planName) {
  return hasPremiumBadge(planName) ? PREMIUM_BADGE_HTML : '';
}

/**
 * Add is_premium flag to an ad object based on advertiser's plan.
 * @param {object} ad
 * @param {string} planName
 * @returns {object} the ad object with is_premium added
 */
function addPremiumFlag(ad, planName) {
  if (ad) {
    ad.is_premium = hasPremiumBadge(planName);
  }
  return ad;
}

/**
 * Add is_premium flag to an array of ads.
 * @param {object[]} ads
 * @param {Map<number, string>} advertiserPlans Map of advertiser_id -> plan_name
 * @returns {object[]} the ads array with is_premium added
 */
function addPremiumFlags(ads, advertiserPlans) {
  if (Array.isArray(ads)) {
    ads.forEach(ad => {
      if (ad && advertiserPlans) {
        const planName = advertiserPlans.get(ad.advertiser_id) || 'FREE';
        ad.is_premium = hasPremiumBadge(planName);
      }
    });
  }
  return ads;
}

/**
 * Generate the CSS for the premium badge.
 * @returns {string}
 */
function getPremiumBadgeCSS() {
  return PREMIUM_BADGE_CSS;
}

module.exports = {
  PREMIUM_BADGE_HTML,
  PREMIUM_BADGE_CSS,
  hasPremiumBadge,
  getPremiumBadge,
  addPremiumFlag,
  addPremiumFlags,
  getPremiumBadgeCSS
};