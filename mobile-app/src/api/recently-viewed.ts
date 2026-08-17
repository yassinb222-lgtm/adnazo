import { apiDelete, apiGet } from './client';
import { listOf } from './list';
import { Ad } from '../types';

export async function listRecentlyViewed(): Promise<Ad[]> {
  const data = await apiGet<unknown>('/api/recently-viewed');
  return listOf<Ad>(data);
}

export async function deleteRecentlyViewedAd(adId: number) {
  return apiDelete(`/api/recently-viewed/${adId}`);
}

export async function clearRecentlyViewed() {
  return apiDelete('/api/recently-viewed');
}
