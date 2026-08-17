import { apiGet } from './client';
import { mobileGet } from './client';
import { Ad, SearchFilters, SearchResult } from '../types';
import { APP_CONFIG } from '../utils/constants';

export async function searchAds(
  query: string,
  filters: SearchFilters = {},
  page = 1,
  limit = APP_CONFIG.DEFAULT_PAGE_SIZE
): Promise<SearchResult> {
  return apiGet<SearchResult>('/api/search', {
    params: { q: query, page, limit, ...filters },
  });
}

export async function getSearchSuggestions(query: string): Promise<string[]> {
  return apiGet<string[]>('/api/search/suggestions', { params: { q: query } });
}

export async function getTrendingSearches(): Promise<Array<{ keyword: string; searches_count: number }>> {
  return apiGet('/api/search/trending');
}

export async function getCategories(): Promise<Array<{ id?: number; name: string }>> {
  return apiGet('/api/categories');
}

export async function getCountries(): Promise<Array<{ id?: number; name: string; code?: string }>> {
  return apiGet('/api/countries');
}

export async function getCities(country?: string): Promise<Array<{ id?: number; name: string }>> {
  return apiGet('/api/cities', { params: country ? { country } : {} });
}

export async function getPlatforms(): Promise<Array<{ id?: number; name: string }>> {
  return apiGet('/api/platforms');
}

export async function getMobileRecommendations(
  type: 'personalized' | 'trending' | 'popular' | 'new' = 'personalized',
  limit = APP_CONFIG.RECOMMENDATION_LIMIT
): Promise<{ ads: Ad[]; count: number; cacheHint: string }> {
  return mobileGet('/recommendations', { params: { type, limit } });
}
