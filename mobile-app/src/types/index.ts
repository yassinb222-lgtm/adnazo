export interface User {
  id: number;
  full_name: string;
  email: string;
  role: string;
  language: string;
  created_at?: string;
}

export interface AuthTokens {
  jwt: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: string;
  tokenType?: string;
}

export interface AuthState {
  user: User | null;
  tokens: AuthTokens | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface Ad {
  id: number;
  title: string;
  description: string;
  category?: string;
  country?: string;
  city?: string;
  brand?: string;
  platform?: string;
  image_url?: string;
  image_thumbnail?: string;
  video_url?: string;
  status?: string;
  views?: number;
  favorites?: number;
  price?: number;
  clicks?: number;
  created_at?: string;
  is_featured?: number | boolean;
  recommendationScore?: number;
  recommendationType?: string;
  advertiser_id?: number;
  is_verified?: boolean;
  seller_name?: string;
  seller_avatar?: string;
  seller_rating?: number;
  review_count?: number;
  join_date?: string;
  active_ads_count?: number;
  seller_phone?: string;
}

export interface SellerProfile {
  id: number;
  seller_name: string;
  seller_avatar?: string;
  seller_rating: number;
  review_count: number;
  join_date?: string;
  active_ads_count: number;
  is_verified: boolean;
  trust_score?: number;
  seller_phone?: string;
}

export interface SearchFilters {
  country?: string;
  city?: string;
  category?: string;
  brand?: string;
  platform?: string;
  min_price?: number;
  max_price?: number;
  sortBy?: 'newest' | 'oldest' | 'most_viewed' | 'most_popular';
}

export interface SearchResult {
  query: string;
  ads: Ad[];
  products: unknown[];
  brands: unknown[];
  advertisers: unknown[];
  categories: unknown[];
  cities: unknown[];
  total: number;
  adsTotal?: number;
  page?: number;
  limit?: number;
  hasMore?: boolean;
}

export interface PaginatedAdsResponse {
  ads: Ad[];
  total: number;
  page: number;
  limit: number;
  hasMore: boolean;
}

export interface MobileEnvelope<T> {
  success: boolean;
  data: T;
  meta: {
    apiVersion: string;
    mobileApiVersion?: string;
    timestamp: string;
  };
  error: MobileError | null;
}

export interface MobileError {
  code: string;
  message: string;
  statusCode: number;
}

export interface DeviceInfo {
  deviceId: string;
  platform: 'ios' | 'android' | 'web' | 'unknown';
  appVersion: string;
  osVersion: string;
  deviceModel: string;
}

export interface MobileSession {
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  refreshExpiresAt?: string;
  tokenType: string;
  sessionId?: number;
}

export interface DeviceRegistration {
  device: {
    id: number;
    userId: number;
    deviceId: string;
    platform: string;
    appVersion: string;
    osVersion: string;
    deviceModel: string;
    pushToken?: string;
    pushProvider?: string;
    isActive: boolean;
    lastSeen: string;
  };
  session: MobileSession;
  activeDevices: number;
}

export interface PushNotificationPayload {
  type: 'message' | 'ad_approval' | 'subscription_renewal' | 'payment_confirmation' | 'verification_update';
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface RecommendationType {
  type: 'personalized' | 'trending' | 'popular' | 'new' | 'similar';
}

export interface SimilarAdsResponse {
  sourceAd: Ad;
  similar: Ad[];
  count: number;
  type: 'similar';
}

export interface Category {
  id?: number;
  name: string;
  slug?: string;
}

export interface Country {
  id?: number;
  name: string;
  code?: string;
}

export type RootStackParamList = {
  Auth: undefined;
  Main: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
};

export type MainTabParamList = {
  Home: undefined;
  Search: undefined;
  Ads: undefined;
  Favorites: undefined;
  Profile: undefined;
};

export type MainStackParamList = {
  Tabs: undefined;
  AdDetails: { adId: number };
  Conversations: undefined;
  Chat: { conversationId: number; otherUserName?: string; adId?: number; sellerId?: number };
  TrustProfile: { userId?: number };
  Reviews: { userId?: number; sellerId?: number };
  Verification: undefined;
  Disputes: undefined;
  Store: { advertiserId?: number; slug?: string; storeName?: string };
  StoreDashboard: { storeName?: string };
  Inventory: undefined;
  SellerAnalytics: { adId?: number };
  Cart: undefined;
  Checkout: undefined;
  Orders: undefined;
  OrderDetails: { orderId?: number };
  AdvancedSearch: undefined;
  SearchResults: { query?: string };
  Nearby: undefined;
  Trending: undefined;
  SellerPromotion: undefined;
  CampaignDashboard: undefined;
  RevenueAnalytics: undefined;
  MarketplaceAssistant: undefined;
  SmartSearch: undefined;
  SellerInsights: undefined;
  DiscoveryHome: undefined;
  AdRecovery: undefined;
  DiscoverySearchResults: { query?: string; keyword?: string; provider?: string; adId?: number };
  SupportTickets: undefined;
  CreateTicket: undefined;
  TicketDetails: { ticketId: number };
  Notifications: undefined;
  SavedSearches: undefined;
  RecentlyViewed: undefined;
  Following: undefined;
  Collections: undefined;
  CollectionDetails: { collectionId: number };
  Comparison: undefined;
  Alerts: undefined;
  SellerCoupons: undefined;
  LanguageSettings: undefined;
};

export interface NotificationState {
  items: PushNotificationPayload[];
  inbox: Array<{ id: number; title?: string; body?: string }>;
  unreadCount: number;
  fcmToken: string | null;
  isRegistered: boolean;
  pushEnabled: boolean;
  isLoading: boolean;
  error: string | null;
}

export interface ProfileState {
  user: User | null;
  devices: number;
  activeSessions: number;
  isLoading: boolean;
  error: string | null;
}

export interface AdsState {
  items: Ad[];
  featured: Ad[];
  selectedAd: Ad | null;
  similarAds: Ad[];
  favoriteIds: number[];
  favoriteItems: Ad[];
  favoritesLoaded: boolean;
  favoritesPage: number;
  favoritesHasMore: boolean;
  isLoading: boolean;
  isLoadingMore: boolean;
  error: string | null;
  page: number;
  hasMore: boolean;
}

export interface SellersState {
  profiles: Record<number, SellerProfile>;
  loadingIds: number[];
  error: string | null;
}

export interface RecommendationsState {
  personalized: Ad[];
  trending: Ad[];
  popular: Ad[];
  newAds: Ad[];
  isLoading: boolean;
  error: string | null;
}
