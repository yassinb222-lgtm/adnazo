import { apiGet } from './client';
import { Ad, SellerProfile } from '../types';

interface AdvertiserReputation {
  advertiser?: {
    id?: number;
    company_name?: string;
    verified?: boolean;
    verification_level?: string;
    verification_date?: string;
    created_at?: string;
    phone?: string;
  } | null;
  trust_score?: {
    average_rating?: number | string;
    review_count?: number;
    trust_score?: number;
  } | null;
}

interface RatingStats {
  avg_rating?: number;
  total_reviews?: number;
}

interface ActiveAdsCountResponse {
  advertiser_id: number;
  active_ads_count: number;
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

export function mapReputationToProfile(
  advertiserId: number,
  reputation: AdvertiserReputation | null,
  ratingStats: RatingStats | null,
  activeAdsCount: number
): SellerProfile {
  const adv = reputation?.advertiser;
  const ts = reputation?.trust_score;
  const rating = toNumber(ratingStats?.avg_rating ?? ts?.average_rating);
  const reviewCount = toNumber(ratingStats?.total_reviews ?? ts?.review_count);

  return {
    id: advertiserId,
    seller_name: adv?.company_name ?? `Seller #${advertiserId}`,
    seller_avatar: undefined,
    seller_rating: rating,
    review_count: reviewCount,
    join_date: adv?.created_at,
    active_ads_count: activeAdsCount,
    is_verified: Boolean(adv?.verified),
    trust_score: ts?.trust_score != null ? toNumber(ts.trust_score) : undefined,
    seller_phone: adv?.phone,
  };
}

export async function getActiveAdsCount(advertiserId: number): Promise<number> {
  const res = await apiGet<ActiveAdsCountResponse>(
    `/api/advertisers/${advertiserId}/active-ads-count`
  ).catch(() => ({ advertiser_id: advertiserId, active_ads_count: 0 }));
  return res.active_ads_count ?? 0;
}

export async function getSellerProfile(advertiserId: number): Promise<SellerProfile> {
  const [reputation, ratingStats, activeAdsCount] = await Promise.all([
    apiGet<AdvertiserReputation>(`/api/advertisers/${advertiserId}/trust-score`).catch(() => null),
    apiGet<RatingStats>(`/api/advertisers/${advertiserId}/rating-stats`).catch(() => null),
    getActiveAdsCount(advertiserId),
  ]);

  return mapReputationToProfile(advertiserId, reputation, ratingStats, activeAdsCount);
}

export function mergeSellerIntoAd(ad: Ad, profile?: SellerProfile | null): Ad {
  if (!profile) return ad;
  return {
    ...ad,
    seller_name: profile.seller_name ?? ad.seller_name,
    seller_avatar: profile.seller_avatar ?? ad.seller_avatar,
    seller_rating: profile.seller_rating ?? ad.seller_rating,
    review_count: profile.review_count ?? ad.review_count,
    join_date: profile.join_date ?? ad.join_date,
    active_ads_count: profile.active_ads_count ?? ad.active_ads_count,
    is_verified: profile.is_verified ?? ad.is_verified,
    seller_phone: profile.seller_phone ?? ad.seller_phone,
  };
}
