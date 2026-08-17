import React, { useEffect, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchFavoritesPage } from '../store/adsSlice';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING } from '../theme/designSystem';
import { Ad, MainStackParamList } from '../types';
import AdCard from '../components/AdCard';
import EmptyState from '../components/EmptyState';
import AppFlashList from '../components/AppFlashList';
import NetworkErrorBanner from '../components/NetworkErrorBanner';
import { Skeleton } from '../components/ui/Skeleton';
import { measureScreenRender } from '../utils/performanceMetrics';

const AD_CARD_ESTIMATED_HEIGHT = SPACING.xxxl * 5 + SPACING.sm;

function FavoritesSkeleton() {
  return (
    <View style={{ padding: SPACING.md, gap: SPACING.sm }}>
      {[1, 2, 3].map((i) => (
        <Skeleton key={i} height={AD_CARD_ESTIMATED_HEIGHT} radius={SPACING.sm} />
      ))}
    </View>
  );
}

export default function FavoritesScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const {
    favoriteItems,
    isLoading,
    isLoadingMore,
    favoritesPage,
    favoritesHasMore,
    error,
  } = useAppSelector((s) => s.ads);

  useEffect(() => {
    const end = measureScreenRender('Favorites');
    return end;
  }, []);

  const reload = useCallback(() => {
    dispatch(fetchFavoritesPage({ page: 1, append: false }));
  }, [dispatch]);

  const loadMore = useCallback(() => {
    if (!isLoading && !isLoadingMore && favoritesHasMore) {
      dispatch(fetchFavoritesPage({ page: favoritesPage + 1, append: true }));
    }
  }, [dispatch, isLoading, isLoadingMore, favoritesHasMore, favoritesPage]);

  const { refreshControl } = useRefreshControl(reload, isLoading);

  useEffect(() => {
    reload();
  }, [reload]);

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.backgroundSecondary },
    list: { padding: SPACING.md, flexGrow: 1 },
  });

  const handleAdPress = useCallback(
    (ad: Ad) => navigation.navigate('AdDetails', { adId: ad.id }),
    [navigation]
  );

  const renderItem = useCallback(
    ({ item }: { item: Ad }) => <AdCard ad={item} onPress={handleAdPress} showFavorite />,
    [handleAdPress]
  );

  if (isLoading && !favoriteItems.length) {
    return (
      <View style={styles.container}>
        <FavoritesSkeleton />
      </View>
    );
  }

  return (
    <AppFlashList
      style={styles.container}
      testID="favorites-screen"
      data={favoriteItems}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
      refreshControl={refreshControl}
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        error && !favoriteItems.length ? (
          <NetworkErrorBanner message={error} onRetry={reload} />
        ) : null
      }
      ListEmptyComponent={
        !error ? (
          <EmptyState
            icon="❤️"
            title="لا توجد مفضلات"
            description="احفظ الإعلانات التي تعجبك لتظهر هنا"
            actionLabel="استكشف الإعلانات"
            onAction={() => navigation.navigate('Home' as never)}
          />
        ) : null
      }
      ListFooterComponent={
        isLoadingMore ? (
          <Skeleton height={AD_CARD_ESTIMATED_HEIGHT} radius={SPACING.sm} style={{ marginTop: SPACING.sm }} />
        ) : null
      }
      contentContainerStyle={styles.list}
    />
  );
}
