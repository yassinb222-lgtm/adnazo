import { apiGet } from './client';
import { listOf } from './list';
import { Ad } from '../types';

export type Storefront = {
  advertiser: {
    id: number;
    name?: string | null;
    website?: string | null;
    city?: string | null;
    country?: string | null;
    phone?: string;
  };
  trust_score?: number;
  trust_badge?: string;
  average_rating?: number;
  review_count?: number;
  followers_count?: number;
  active_ads_count?: number;
  member_since?: string | null;
};

export async function getStorefront(advertiserId: number): Promise<Storefront> {
  return apiGet(`/api/storefront/${advertiserId}`);
}

export async function getStorefrontAds(
  advertiserId: number,
  limit = 20,
  offset = 0
): Promise<{ items: Ad[]; total: number; limit: number; offset: number; hasMore: boolean }> {
  const data = await apiGet<{ items?: Ad[]; total?: number; limit?: number; offset?: number; hasMore?: boolean }>(
    `/api/storefront/${advertiserId}/ads`,
    { params: { limit, offset } }
  );
  return {
    items: listOf<Ad>(data),
    total: data.total ?? 0,
    limit: data.limit ?? limit,
    offset: data.offset ?? offset,
    hasMore: Boolean(data.hasMore)
  };
}
