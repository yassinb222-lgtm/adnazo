import React, { useCallback } from 'react';
import { View } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { clearRecentlyViewed, listRecentlyViewed } from '../api/recently-viewed';
import { Ad, MainStackParamList } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import AdCard from '../components/AdCard';
import AppFlashList from '../components/AppFlashList';
import EmptyState from '../components/EmptyState';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';

export default function RecentlyViewedScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const loader = useCallback(() => listRecentlyViewed(), []);
  const { data: items, loading, error, reload } = useAsyncLoad(loader, [] as Ad[]);

  return (
    <View style={styles.container} testID="recently-viewed-screen">
      {items.length ? (
        <Button
          label="Clear all"
          variant="ghost"
          rtl={false}
          onPress={async () => { await clearRecentlyViewed(); reload(); }}
        />
      ) : null}
      <ScreenState loading={loading} error={error} onRetry={reload} loadingMessage="Loading history…">
        <AppFlashList
          data={items}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={
            <EmptyState
              title="No recently viewed ads"
              description="Ads you open will appear here."
              rtl={false}
            />
          }
          renderItem={({ item }) => (
            <AdCard
              ad={item}
              onPress={(ad) => navigation.navigate('AdDetails', { adId: ad.id })}
              showFavorite
            />
          )}
        />
      </ScreenState>
    </View>
  );
}
