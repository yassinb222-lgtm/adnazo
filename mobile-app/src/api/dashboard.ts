import { apiGet } from './client';
import { listOf } from './list';
import { Ad } from '../types';

export async function getDashboardOverview(): Promise<Record<string, unknown>> {
  return apiGet('/api/dashboard/overview');
}

export async function getDashboardAds(): Promise<Ad[]> {
  const data = await apiGet<unknown>('/api/dashboard/ads');
  return listOf<Ad>(data);
}

export async function getAdStats(adId: number): Promise<{ view_count?: number; favorite_count?: number; ad_id?: number }> {
  return apiGet(`/api/ads/${adId}/stats`);
}
