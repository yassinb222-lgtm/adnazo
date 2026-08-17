/**
 * Mobile branding configuration (Phase 14.10 / Phase 6)
 * Mirrors server src/config/company.js + brand-identity.js — keep in sync.
 */
export const branding = {
  appName: 'Adnazo',
  companyName: 'Adnazo',
  slogan: 'Discover. Connect. Trade.',
  mission: 'Helping users discover and recover advertisements legally.',
  vision: 'Global advertisement discovery platform.',
  siteUrl: 'https://adnazo.com',
  supportEmail: 'support@adnazo.com',
  businessEmail: 'business@adnazo.com',
  privacyEmail: 'privacy@adnazo.com',
  legalAddress: 'Casablanca Financial City, Casablanca, Morocco',
  defaultNotificationTitle: 'Adnazo',
  legacyAppName: 'AdsMarket',
  legalPages: {
    privacy: 'https://adnazo.com/privacy',
    terms: 'https://adnazo.com/terms',
    cookies: 'https://adnazo.com/cookies',
    about: 'https://adnazo.com/about',
    contact: 'https://adnazo.com/contact',
  },
  version: {
    marketing: '1.0.0',
    build: '1',
  },
  assets: {
    logo: '/public/branding/logo.png',
    icon: '/public/branding/icon.png',
    splash: '/public/branding/splash.png',
  },
} as const;

export default branding;
