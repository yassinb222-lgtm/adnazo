import { useEffect, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import { fetchSellerProfile } from '../store/sellersSlice';
import { applySellerFieldsToAd } from '../store/adsSlice';
import { mergeSellerIntoAd } from '../api/sellers';
import { Ad } from '../types';

export function useAdSellerTrust(ad: Ad): Ad {
  const advertiserId = ad.advertiser_id;
  const dispatch = useAppDispatch();
  const profile = useAppSelector((s) =>
    advertiserId ? s.sellers.profiles[advertiserId] : undefined
  );
  const loading = useAppSelector((s) =>
    advertiserId ? s.sellers.loadingIds.includes(advertiserId) : false
  );

  useEffect(() => {
    if (!advertiserId || profile || loading) return;
    dispatch(fetchSellerProfile(advertiserId));
  }, [advertiserId, profile, loading, dispatch]);

  useEffect(() => {
    if (!profile) return;
    dispatch(
      applySellerFieldsToAd({
        advertiserId: profile.id,
        fields: {
          seller_name: profile.seller_name,
          seller_avatar: profile.seller_avatar,
          seller_rating: profile.seller_rating,
          review_count: profile.review_count,
          join_date: profile.join_date,
          active_ads_count: profile.active_ads_count,
          is_verified: profile.is_verified,
          seller_phone: profile.seller_phone,
        },
      })
    );
  }, [profile, dispatch]);

  return useMemo(() => mergeSellerIntoAd(ad, profile), [ad, profile]);
}
