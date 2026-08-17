/**
 * Discovery API Client — Adnazo Discovery Mobile (Phase 17.2)
 *
 * Typed client for the backend `/api/discovery/*` endpoints.
 * Uses the existing `apiClient` from client.ts (no auth wrapper needed for
 * public discovery endpoints, but the client handles auth if available).
 */
import { apiGet, apiPost } from './client';

/**
 * A single record from the ad_index read-model.
 * Maps to the discovery API response shape, not the legacy Ad type.
 */
export interface DiscoveryAd {
  id: number;
  external_id: string;
  source_platform: string;
  advertiser_name: string;
  ad_title: string;
  ad_description: string;
  category: string;
  subcategory: string;
  country: string;
  city: string;
  gender: string;
  media_url: string;
  destination_url: string;
  publication_date: string;
  status: string;
  source_url: string;
  attribution: string;
  license: string;
}

export interface DiscoverySearchResponse {
  success: boolean;
  query: string;
  rows: DiscoveryAd[];
  total: number;
  limit: number;
  offset: number;
  filters: Record<string, string>;
}

export interface DiscoveryRecoveryResponse {
  success: boolean;
  parsed: Record<string, string | null>;
  results: Array<{ ad: Partial<DiscoveryAd>; score: number; reasons: string[] }>;
  total: number;
  search_backend?: string;
  nlu?: { intent: string; entities: Record<string, unknown>; meilisearch: string };
}

export interface DiscoveryTrendingItem {
  category: string;
  count: number;
}

export interface DiscoverySource {
  source_key: string;
  display_name: string;
  kind: string;
  attribution_required: boolean;
  rate_limit_per_min: number;
  requires_api_key: boolean;
  indexing_status: string;
}

export interface DiscoveryAnalyticsSummary {
  total_searches: number;
  total_recoveries: number;
  successful_recoveries: number;
  failed_searches: number;
  platform_usage: Array<{ platform: string; count: number }>;
  city_usage: Array<{ city: string; count: number }>;
  category_usage: Array<{ category: string; count: number }>;
}

/**
 * Search the unified ad index.
 * GET /api/discovery/search
 */
export async function searchDiscovery(params: {
  keyword?: string;
  q?: string;
  country?: string;
  city?: string;
  category?: string;
  gender?: string;
  platform?: string;
  provider?: string;
  date_range?: string;
  limit?: number;
  offset?: number;
  session_id?: string;
  nlu?: boolean | '1';
  discovery?: boolean | '1';
}): Promise<DiscoverySearchResponse> {
  const queryParams: Record<string, string | number | undefined> = { ...params };
  if (params.nlu) queryParams.nlu = '1';
  if (params.discovery) queryParams.discovery = '1';
  if (params.provider && !params.platform) queryParams.platform = params.provider;
  return apiGet<DiscoverySearchResponse>('/api/discovery/search', { params: queryParams });
}

/**
 * Recovery endpoint — structured or natural-language query.
 * POST /api/discovery/recover
 */
export async function recoverAd(
  body: {
    query?: string;
    keyword?: string;
    country?: string;
    city?: string;
    category?: string;
    gender?: string;
    platform?: string;
    date_range?: string;
    limit?: number;
  }
): Promise<DiscoveryRecoveryResponse> {
  return apiPost<DiscoveryRecoveryResponse>('/api/discovery/recover', body);
}

/**
 * Get a single ad by its ad_index id.
 * GET /api/discovery/ad/:id
 */
export async function getDiscoveryAdById(id: number | string): Promise<{ success: boolean; ad: DiscoveryAd }> {
  return apiGet<{ success: boolean; ad: DiscoveryAd }>(`/api/discovery/ad/${id}`);
}

/**
 * Get trending categories.
 * GET /api/discovery/trending
 */
export async function getDiscoveryTrending(limit = 10): Promise<{ success: boolean; trending: DiscoveryTrendingItem[] }> {
  return apiGet<{ success: boolean; trending: DiscoveryTrendingItem[] }>('/api/discovery/trending', { params: { limit } });
}

/**
 * Get available categories with counts.
 * GET /api/discovery/categories
 */
export async function getDiscoveryCategories(): Promise<{ success: boolean; categories: Array<{ category: string; count: number }> }> {
  return apiGet<{ success: boolean; categories: Array<{ category: string; count: number }> }>('/api/discovery/categories');
}

/**
 * Get available platforms with compliance info.
 * GET /api/discovery/platforms
 */
export async function getDiscoveryPlatforms(): Promise<{ success: boolean; platforms: DiscoverySource[] }> {
  return apiGet<{ success: boolean; platforms: DiscoverySource[] }>('/api/discovery/platforms');
}

export async function getDiscoveryAdvertisers(limit = 50, offset = 0): Promise<{
  success: boolean;
  rows: Array<{ advertiser_name: string; source_platform: string; ad_count: number; latest_ad_date: string }>;
  total: number;
}> {
  return apiGet('/api/discovery/advertisers', { params: { limit, offset } });
}

/**
 * Get discovery analytics summary.
 * GET /api/discovery/analytics
 */
export async function getDiscoveryAnalytics(): Promise<{ success: boolean; analytics: DiscoveryAnalyticsSummary }> {
  return apiGet<{ success: boolean; analytics: DiscoveryAnalyticsSummary }>('/api/discovery/analytics');
}