import { apiGet } from './client';
import { mobileGet } from './client';
import { Ad, PaginatedAdsResponse } from '../types';
import { APP_CONFIG } from '../utils/constants';

export async function getAds(params?: Record<string, string | number>): Promise<Ad[]> {
  const data = await apiGet<Ad[] | PaginatedAdsResponse>('/api/ads', { params });
  if (Array.isArray(data)) return data;
  return data.ads;
}

export async function getAdsPaginated(
  page = 1,
  limit = APP_CONFIG.DEFAULT_PAGE_SIZE,
  params?: Record<string, string | number>
): Promise<PaginatedAdsResponse> {
  const data = await apiGet<Ad[] | PaginatedAdsResponse>('/api/ads', {
    params: { page, limit, ...params },
  });
  if (Array.isArray(data)) {
    const offset = (page - 1) * limit;
    const slice = data.slice(offset, offset + limit);
    return {
      ads: slice,
      total: data.length,
      page,
      limit,
      hasMore: offset + slice.length < data.length,
    };
  }
  return data;
}

export async function getFeaturedAds(limit = APP_CONFIG.DEFAULT_PAGE_SIZE): Promise<Ad[]> {
  return apiGet<Ad[]>('/api/featured-ads', { params: { limit } });
}

export async function getFavoritesPaginated(
  page = 1,
  limit = APP_CONFIG.DEFAULT_PAGE_SIZE
): Promise<PaginatedAdsResponse> {
  const data = await apiGet<Ad[] | PaginatedAdsResponse>('/api/favorites', {
    params: { page, limit },
  });
  if (Array.isArray(data)) {
    const offset = (page - 1) * limit;
    const slice = data.slice(offset, offset + limit);
    return {
      ads: slice,
      total: data.length,
      page,
      limit,
      hasMore: offset + slice.length < data.length,
    };
  }
  return data;
}

export async function getFavorites(): Promise<Ad[]> {
  const page = await getFavoritesPaginated(1, APP_CONFIG.DEFAULT_PAGE_SIZE);
  if (!page.hasMore) return page.ads;
  const all = [...page.ads];
  let nextPage = 2;
  while (nextPage <= Math.ceil(page.total / page.limit)) {
    const next = await getFavoritesPaginated(nextPage, page.limit);
    all.push(...next.ads);
    if (!next.hasMore) break;
    nextPage += 1;
  }
  return all;
}

export async function addFavorite(adId: number): Promise<unknown> {
  const { apiPost } = await import('./client');
  return apiPost('/api/favorites', { ad_id: adId });
}

export async function removeFavorite(adId: number): Promise<unknown> {
  const { apiClient } = await import('./client');
  const response = await apiClient.delete(`/api/favorites/${adId}`);
  return response.data;
}

export async function getAdById(adId: number, ads?: Ad[], enrich = true): Promise<Ad | null> {
  let ad: Ad | null = null;
  if (ads) {
    ad = ads.find((a) => a.id === adId) ?? null;
  }
  if (!ad) {
    try {
      ad = await apiGet<Ad>(`/api/ads/${adId}`);
    } catch {
      ad = null;
    }
  }
  if (!ad || !enrich || !ad.advertiser_id) return ad;
  try {
    const { getSellerProfile } = await import('./sellers');
    const profile = await getSellerProfile(ad.advertiser_id);
    const { mergeSellerIntoAd } = await import('./sellers');
    return mergeSellerIntoAd(ad, profile);
  } catch {
    return ad;
  }
}

export async function getMobileDashboard(): Promise<{
  stats: Record<string, unknown>;
  recentAds: Ad[];
  notifications: unknown[];
  cacheHint: string;
}> {
  return mobileGet('/dashboard');
}
