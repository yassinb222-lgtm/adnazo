import { useEffect } from 'react';
import { useAppDispatch, useAppSelector } from './useStore';
import { restoreSession } from '../store/authSlice';
import { fetchFavorites, clearFavorites } from '../store/adsSlice';
import { clearSellerProfiles } from '../store/sellersSlice';
import { initializeClient, setOnUnauthorized } from '../api/client';
import { initializePushNotifications, setNotificationHandler } from '../services/push-notifications';
import { addNotification } from '../store/notificationsSlice';

export function useAuthBootstrap() {
  const dispatch = useAppDispatch();
  const { isLoading, isAuthenticated } = useAppSelector((s) => s.auth);

  useEffect(() => {
    initializeClient();
    setOnUnauthorized(() => dispatch(restoreSession()));
    dispatch(restoreSession());
  }, [dispatch]);

  useEffect(() => {
    if (isAuthenticated) {
      setNotificationHandler((notification) => {
        dispatch(addNotification(notification));
      });
      initializePushNotifications().catch(() => {});
      dispatch(fetchFavorites());
    } else {
      dispatch(clearFavorites());
      dispatch(clearSellerProfiles());
    }
  }, [isAuthenticated, dispatch]);

  return { isLoading, isAuthenticated };
}