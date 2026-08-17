/**
 * Company Configuration — Adnazo Launch Readiness (Phase 6)
 *
 * Single source of truth for company identity, legal contacts, and social links.
 * Used by legal pages, contact center, API docs, and platform reviews (Meta/Google).
 */
const branding = require('./branding');

const company = {
  ...branding,

  legalName: process.env.COMPANY_LEGAL_NAME || branding.companyName,
  foundedYear: process.env.COMPANY_FOUNDED || '2024',
  legalAddress: process.env.COMPANY_LEGAL_ADDRESS || 'Casablanca Financial City, Casablanca, Morocco',
  phone: process.env.COMPANY_PHONE || '+212 5 22 00 00 00',
  businessEmail: process.env.BUSINESS_EMAIL || 'business@adnazo.com',
  privacyEmail: process.env.PRIVACY_EMAIL || 'privacy@adnazo.com',
  dpoEmail: process.env.DPO_EMAIL || 'dpo@adnazo.com',
  supportHours: process.env.SUPPORT_HOURS || 'Monday – Friday, 9:00 AM – 6:00 PM (GMT+1)',

  mission:
    process.env.COMPANY_MISSION ||
    'Helping users discover and recover advertisements legally.',
  vision:
    process.env.COMPANY_VISION ||
    'Global advertisement discovery platform.',

  social: {
    twitter: process.env.SOCIAL_TWITTER || 'https://twitter.com/adnazo',
    linkedin: process.env.SOCIAL_LINKEDIN || 'https://linkedin.com/company/adnazo',
    facebook: process.env.SOCIAL_FACEBOOK || 'https://facebook.com/adnazo',
    instagram: process.env.SOCIAL_INSTAGRAM || 'https://instagram.com/adnazo',
  },

  /** Public-safe payload for Meta/Google review and mobile clients */
  toPublic() {
    return {
      appName: this.appName,
      companyName: this.companyName,
      legalName: this.legalName,
      slogan: this.slogan,
      siteUrl: this.siteUrl,
      mission: this.mission,
      vision: this.vision,
      supportEmail: this.supportEmail,
      businessEmail: this.businessEmail,
      privacyEmail: this.privacyEmail,
      phone: this.phone,
      legalAddress: this.legalAddress,
      supportHours: this.supportHours,
      social: this.social,
      foundedYear: this.foundedYear,
    };
  },
};

module.exports = company;
