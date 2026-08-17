import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { getDashboardAds, getDashboardOverview } from '../api/dashboard';
import { Ad, MainStackParamList } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Button } from '../components/ui';
import branding from '../config/branding';

export default function StoreDashboardScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [overview, setOverview] = useState<Record<string, unknown>>({});
  const [ads, setAds] = useState<Ad[]>([]);

  const load = useCallback(() => {
    getDashboardOverview().then(setOverview).catch(() => setOverview({}));
    getDashboardAds().then(setAds).catch(() => setAds([]));
  }, []);
  useEffect(() => { load(); }, [load]);

  const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg, backgroundColor: palette.backgroundSecondary },
    card: { backgroundColor: palette.card, borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.sm }
  });

  return (
    <ScrollView style={styles.container} testID="store-dashboard-screen">
      <Text style={Typography.bodySm(palette.primary, false)}>{branding.appName} Seller</Text>
      <Text style={Typography.title(palette.text, false)}>Dashboard</Text>
      <View style={styles.card}>
        {Object.entries(overview).slice(0, 8).map(([k, v]) => (
          <Text key={k} style={Typography.bodySm(palette.textSecondary, false)}>{k}: {String(v)}</Text>
        ))}
      </View>
      <Text style={Typography.bodyLg(palette.text, false)}>Your ads ({ads.length})</Text>
      {ads.map((ad) => (
        <View key={ad.id} style={styles.card}>
          <Text style={Typography.body(palette.text, false)}>{ad.title}</Text>
          <Button label="Stats" variant="secondary" onPress={() => navigation.navigate('SellerAnalytics', { adId: ad.id })} />
        </View>
      ))}
      <Button label="View analytics" onPress={() => navigation.navigate('SellerAnalytics', { adId: ads[0]?.id })} />
    </ScrollView>
  );
}
