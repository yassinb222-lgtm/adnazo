import { Ad } from '../types';

/** Whether to show verified seller badge on listing surfaces. */
export function isVerifiedAd(ad: Ad): boolean {
  return Boolean(ad.is_verified);
}

export function formatSellerRating(rating?: number): string {
  if (rating == null || rating <= 0) return '';
  return rating.toFixed(1);
}

export function hasSellerTrustSignals(ad: Ad): boolean {
  return Boolean(
    isVerifiedAd(ad) ||
      (ad.seller_rating != null && ad.seller_rating > 0) ||
      (ad.review_count != null && ad.review_count > 0) ||
      (ad.active_ads_count != null && ad.active_ads_count > 0) ||
      ad.join_date
  );
}