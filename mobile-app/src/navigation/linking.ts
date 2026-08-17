import { APP_CONFIG, LEGAL_URLS } from '../utils/constants';

export const NAV_PREFIXES = [
  `${APP_CONFIG.DEEP_LINK_SCHEME}://`,
  LEGAL_URLS.site,
  LEGAL_URLS.siteWww,
];

/** Production deep-link map (Android App Links + iOS Universal Links + custom scheme). */
export const navigationLinking = {
  prefixes: NAV_PREFIXES,
  config: {
    screens: {
      Main: {
        path: '',
        screens: {
          Tabs: {
            path: '',
            screens: {
              Home: 'home',
              Search: 'search',
              Ads: 'ads',
              Favorites: 'favorites',
              Profile: 'profile',
            },
          },
          AdDetails: 'ad/:adId',
          Store: 'store/:advertiserId',
          Reviews: 'reviews/:userId',
          TrustProfile: 'trust/:userId',
          Conversations: 'messages',
          Chat: 'chat/:conversationId',
          Notifications: 'notifications',
          SupportTickets: 'support',
          TicketDetails: 'support/:ticketId',
          Collections: 'collections',
          CollectionDetails: 'collections/:collectionId',
          Comparison: 'compare',
          Alerts: 'alerts',
          SavedSearches: 'saved-searches',
          RecentlyViewed: 'recent',
          Following: 'following',
          Orders: 'orders',
          OrderDetails: 'orders/:orderId',
          Cart: 'cart',
          Checkout: 'checkout',
          Verification: 'verification',
          LanguageSettings: 'language',
        },
      },
      Auth: {
        path: 'auth',
        screens: {
          Login: 'login',
          Register: 'register',
          ForgotPassword: 'forgot-password',
        },
      },
    },
  },
};
