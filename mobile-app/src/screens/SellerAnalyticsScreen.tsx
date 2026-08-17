import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getAdStats, getDashboardAds, getDashboardOverview } from '../api/dashboard';
import { Ad, MainStackParamList } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import branding from '../config/branding';

type Props = NativeStackScreenProps<MainStackParamList, 'SellerAnalytics'>;

export default function SellerAnalyticsScreen({ route }: Props) {
  const adId = route.params?.adId;
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [overview, setOverview] = useState<Record<string, unknown>>({});
  const [stats, setStats] = useState<{ view_count?: number; favorite_count?: number } | null>(null);
  const [ads, setAds] = useState<Ad[]>([]);

  const load = useCallback(() => {
    getDashboardOverview().then(setOverview).catch(() => setOverview({}));
    getDashboardAds().then(setAds).catch(() => setAds([]));
    if (adId) getAdStats(adId).then(setStats).catch(() => setStats(null));
  }, [adId]);
  useEffect(() => { load(); }, [load]);

  const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg, backgroundColor: palette.backgroundSecondary },
    metric: { backgroundColor: palette.card, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm }
  });

  return (
    <ScrollView style={styles.container} testID="seller-analytics-screen">
      <Text style={Typography.bodySm(palette.primary, false)}>{branding.appName} Analytics</Text>
      <Text style={Typography.title(palette.text, false)}>Seller Analytics</Text>
      <View style={styles.metric}>
        <Text style={Typography.bodyLg(palette.text, false)}>Views {stats?.view_count ?? Number(overview.views ?? 0)}</Text>
        <Text style={Typography.bodyLg(palette.text, false)}>Favorites {stats?.favorite_count ?? 0}</Text>
      </View>
      {ads.map((ad) => (
        <View key={ad.id} style={styles.metric}>
          <Text style={Typography.body(palette.text, false)}>{ad.title}</Text>
          <Text style={Typography.caption(palette.textSecondary, false)}>#{ad.id}</Text>
        </View>
      ))}
    </ScrollView>
  );
}
