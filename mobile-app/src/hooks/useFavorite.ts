import { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import { selectIsFavorite, toggleFavorite } from '../store/adsSlice';
import { Ad } from '../types';

export function useFavorite(ad: Ad | number) {
  const adId = typeof ad === 'number' ? ad : ad.id;
  const adObj = typeof ad === 'number' ? undefined : ad;
  const dispatch = useAppDispatch();
  const isFavorite = useAppSelector((s) => selectIsFavorite(s, adId));

  const toggle = useCallback(() => {
    dispatch(toggleFavorite(adObj ?? adId));
  }, [dispatch, adId, adObj]);

  return { isFavorite, toggle };
}
