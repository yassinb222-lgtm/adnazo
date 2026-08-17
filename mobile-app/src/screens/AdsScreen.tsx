import React, { useEffect, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchAds } from '../store/adsSlice';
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

export default function AdsScreen() {
  const dispatch = useAppDispatch();
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const { items, isLoading, isLoadingMore, hasMore, page, error } = useAppSelector((s) => s.ads);

  useEffect(() => {
    const end = measureScreenRender('Ads');
    return end;
  }, []);

  const reload = useCallback(() => {
    dispatch(fetchAds({ page: 1, append: false }));
  }, [dispatch]);

  const loadMore = useCallback(() => {
    if (!isLoading && !isLoadingMore && hasMore) {
      dispatch(fetchAds({ page: page + 1, append: true }));
    }
  }, [dispatch, isLoading, isLoadingMore, hasMore, page]);

  const { refreshControl } = useRefreshControl(reload, isLoading);

  useEffect(() => {
    reload();
  }, [reload]);

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.backgroundSecondary },
    list: { padding: SPACING.md },
  });

  const handleAdPress = useCallback(
    (ad: Ad) => navigation.navigate('AdDetails', { adId: ad.id }),
    [navigation]
  );

  const renderItem = useCallback(
    ({ item }: { item: Ad }) => <AdCard ad={item} onPress={handleAdPress} showFavorite />,
    [handleAdPress]
  );

  if (isLoading && !items.length) {
    return (
      <View style={[styles.container, styles.list]}>
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} height={AD_CARD_ESTIMATED_HEIGHT} radius={SPACING.sm} style={{ marginBottom: SPACING.sm }} />
        ))}
      </View>
    );
  }

  return (
    <AppFlashList
      style={styles.container}
      testID="ads-screen"
      data={items}
      keyExtractor={(item) => String(item.id)}
      renderItem={renderItem}
      refreshControl={refreshControl}
      onEndReached={loadMore}
      onEndReachedThreshold={0.4}
      ListHeaderComponent={
        error && !items.length ? (
          <NetworkErrorBanner message={error} onRetry={reload} />
        ) : null
      }
      ListEmptyComponent={
        !error ? (
          <EmptyState icon="📋" title="لا توجد إعلانات" description="تحقق لاحقاً أو اسحب للتحديث" />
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
