import { resolveApiBaseUrl } from '../config/api-env';

export const API_CONFIG = {
  BASE_URL: resolveApiBaseUrl(),
  MOBILE_V1_PREFIX: '/api/mobile/v1',
  MOBILE_V1_ALIAS: '/api/v1/mobile',
  TIMEOUT: 30000,
  MAX_RETRIES: 3,
  RETRY_DELAY_MS: 1000
};

export const STORAGE_KEYS = {
  JWT: '@nexad/jwt',
  ACCESS_TOKEN: '@nexad/access_token',
  REFRESH_TOKEN: '@nexad/refresh_token',
  USER: '@nexad/user',
  DEVICE_ID: '@nexad/device_id',
  FCM_TOKEN: '@nexad/fcm_token',
  SESSION_EXPIRES: '@nexad/session_expires'
};

export const APP_CONFIG = {
  APP_VERSION: '1.0.0',
  BUILD_NUMBER: '1',
  API_VERSION: 'v1',
  DEFAULT_PAGE_SIZE: 20,
  RECOMMENDATION_LIMIT: 8,
  SIMILAR_ADS_LIMIT: 6,
  DEEP_LINK_SCHEME: 'adnazo',
  ANDROID_APPLICATION_ID: 'com.adnazoscaffold',
  IOS_BUNDLE_ID: 'org.reactjs.native.example.AdnazoScaffold',
};

export const LEGAL_URLS = {
  site: 'https://adnazo.com',
  siteWww: 'https://www.adnazo.com',
  privacy: 'https://adnazo.com/privacy',
  terms: 'https://adnazo.com/terms',
  cookies: 'https://adnazo.com/cookies',
  support: 'mailto:support@adnazo.com',
};

export const RECOMMENDATION_TYPES = ['personalized', 'trending', 'popular', 'new'] as const;

export const PUSH_NOTIFICATION_TYPES = [
  'message',
  'ad_approval',
  'subscription_renewal',
  'payment_confirmation',
  'verification_update'
] as const;

export const TAB_ROUTES = {
  HOME: 'Home',
  SEARCH: 'Search',
  ADS: 'Ads',
  FAVORITES: 'Favorites',
  PROFILE: 'Profile'
} as const;

export const AUTH_ROUTES = {
  LOGIN: 'Login',
  REGISTER: 'Register',
  FORGOT_PASSWORD: 'ForgotPassword'
} as const;

/** Grouped Profile hub sections (Phase 9.1) — same destinations as before. */
export const PROFILE_HUB_SECTIONS = [
  {
    title: 'Activity',
    routes: ['Conversations', 'Notifications', 'SupportTickets'],
  },
  {
    title: 'Saved',
    routes: ['RecentlyViewed', 'Following', 'Collections', 'Comparison', 'Alerts'],
  },
  {
    title: 'Trust',
    routes: ['TrustProfile', 'Reviews', 'Verification', 'Disputes'],
  },
  {
    title: 'Commerce',
    routes: ['Orders', 'Cart'],
  },
  {
    title: 'Seller',
    routes: [
      'Store',
      'StoreDashboard',
      'Inventory',
      'SellerAnalytics',
      'SellerPromotion',
      'SellerCoupons',
      'CampaignDashboard',
      'RevenueAnalytics',
    ],
  },
  {
    title: 'Settings',
    routes: ['LanguageSettings', 'MarketplaceAssistant', 'SellerInsights'],
  },
] as const;

/** Stack screens reachable from Profile hub (Phase 16.5 + Phase 8) */
export const PROFILE_HUB_ROUTES = PROFILE_HUB_SECTIONS.flatMap((section) => [...section.routes]);

/** Stack screens reachable from Search hub */
export const SEARCH_HUB_ROUTES = [
  'AdvancedSearch',
  'SearchResults',
  'Nearby',
  'Trending',
  'SmartSearch',
  'SavedSearches'
] as const;
