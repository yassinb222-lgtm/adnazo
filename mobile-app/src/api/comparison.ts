import { apiDelete, apiGet, apiPost } from './client';
import { listOf } from './list';

export type ComparisonItem = {
  ad_id: number;
  title?: string;
  price?: number | null;
  category?: string | null;
  advertiser?: string | null;
  city?: string | null;
  condition?: string | null;
  created_at?: string | null;
  view_count?: number;
  favorite_count?: number;
};

export async function addToComparison(adId: number) {
  return apiPost('/api/comparison', { ad_id: adId });
}

export async function getComparison(): Promise<{ items: ComparisonItem[]; active?: ComparisonItem[]; count?: number }> {
  const data = await apiGet<unknown>('/api/comparison');
  const items = listOf<ComparisonItem>(data);
  return { ...(typeof data === 'object' && data ? data : {}), items } as {
    items: ComparisonItem[];
    active?: ComparisonItem[];
    count?: number;
  };
}

export async function removeFromComparison(adId: number) {
  return apiDelete(`/api/comparison/${adId}`);
}

export async function clearComparison() {
  return apiDelete('/api/comparison');
}
