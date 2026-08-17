import { apiGet } from './client';
import { listOf } from './list';
import { Ad, SimilarAdsResponse } from '../types';
import { APP_CONFIG } from '../utils/constants';

function toAds(data: unknown): Ad[] {
  return listOf<Ad>(data).map((row) => ({
    ...row,
    id: Number((row as Ad).id ?? (row as { ad_id?: number }).ad_id),
    title: row.title || '',
    description: row.description || ''
  }));
}

export async function getRecommendations(limit = APP_CONFIG.RECOMMENDATION_LIMIT): Promise<{ ads: Ad[]; count: number }> {
  const data = await apiGet<unknown>('/api/recommendations', { params: { limit } });
  const ads = toAds(data);
  return { ads, count: ads.length };
}

export async function getTrendingAds(limit = APP_CONFIG.RECOMMENDATION_LIMIT): Promise<{ ads: Ad[]; count: number }> {
  const data = await apiGet<unknown>('/api/recommendations/trending', { params: { limit } });
  const ads = toAds(data);
  return { ads, count: ads.length };
}

export async function getSimilarAds(
  adId: number,
  limit = APP_CONFIG.SIMILAR_ADS_LIMIT
): Promise<SimilarAdsResponse> {
  const data = await apiGet<unknown>(`/api/recommendations/similar/${adId}`, { params: { limit } });
  const similar = toAds(data);
  return {
    sourceAd: { id: adId, title: '', description: '' },
    similar,
    count: similar.length,
    type: 'similar'
  };
}
