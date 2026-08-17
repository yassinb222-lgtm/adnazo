import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { getStorefront, getStorefrontAds, Storefront } from '../api/storefront';
import { Ad, MainStackParamList } from '../types';
import { useAppSelector } from '../hooks/useStore';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import AdCard from '../components/AdCard';
import AppFlashList from '../components/AppFlashList';
import FollowButton from '../components/FollowButton';
import EmptyState from '../components/EmptyState';
import ScreenState from '../components/ScreenState';
import { Button, Card } from '../components/ui';
import { shareStorefront } from '../utils/marketplaceActions';
import { useAsyncLoad } from '../hooks/useAsyncLoad';

type Props = NativeStackScreenProps<MainStackParamList, 'Store'>;

type StorefrontPayload = { profile: Storefront | null; ads: Ad[] };

export default function StorefrontScreen({ route, navigation }: Props) {
  const authId = useAppSelector((s) => s.auth.user?.id);
  const advertiserId = route.params?.advertiserId || authId;
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loader = useCallback(async (): Promise<StorefrontPayload> => {
    if (!advertiserId) return { profile: null, ads: [] };
    const [sf, list] = await Promise.all([
      getStorefront(advertiserId),
      getStorefrontAds(advertiserId),
    ]);
    setLoadError(null);
    return { profile: sf, ads: list.items };
  }, [advertiserId]);

  const { data, loading, error, reload } = useAsyncLoad(loader, { profile: null, ads: [] });
  const profile = data.profile;
  const ads = data.ads;
  const displayError = error || loadError;

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.backgroundSecondary },
    header: { padding: SPACING.lg, backgroundColor: palette.card, gap: SPACING.xs },
    stats: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      padding: SPACING.md,
    },
    statCard: { minWidth: '22%', flexGrow: 1 },
    statValue: { ...Typography.titleSm(palette.text, false), textAlign: 'center' },
    statLabel: { ...Typography.caption(palette.textSecondary, false), textAlign: 'center', marginTop: SPACING.xxs },
    actions: { flexDirection: 'row', gap: SPACING.sm, marginTop: SPACING.sm, flexWrap: 'wrap' },
    badge: {
      alignSelf: 'flex-start',
      backgroundColor: palette.primaryLight,
      borderRadius: RADIUS.pill,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xxs,
    },
  });

  if (!advertiserId && !loading) {
    return (
      <EmptyState
        title="No storefront"
        description="Sign in or open a seller profile to view a store."
        rtl={false}
      />
    );
  }

  return (
    <View style={styles.container} testID="storefront-screen">
      <ScreenState
        loading={loading}
        error={displayError}
        onRetry={reload}
        loadingMessage="Loading storefront…"
      >
        <View style={styles.header}>
          <Text style={Typography.title(palette.text, false)}>
            {profile?.advertiser?.name || `Advertiser #${advertiserId}`}
          </Text>
          <View style={styles.badge}>
            <Text style={Typography.caption(palette.primary, false)}>
              {profile?.trust_badge || 'Seller'} · Trust {profile?.trust_score ?? '—'}
            </Text>
          </View>
          {profile?.advertiser?.city ? (
            <Text style={Typography.bodySm(palette.textSecondary, false)}>{profile.advertiser.city}</Text>
          ) : null}
          <View style={styles.actions}>
            {advertiserId ? <FollowButton advertiserId={advertiserId} /> : null}
            {advertiserId ? (
              <Button
                label="Share"
                variant="secondary"
                rtl={false}
                onPress={() =>
                  shareStorefront(profile?.advertiser?.name || `Store #${advertiserId}`, advertiserId)
                }
              />
            ) : null}
          </View>
        </View>
        <View style={styles.stats}>
          <StatCard label="Rating" value={String(profile?.average_rating ?? 0)} styles={styles} />
          <StatCard label="Reviews" value={String(profile?.review_count ?? 0)} styles={styles} />
          <StatCard label="Followers" value={String(profile?.followers_count ?? 0)} styles={styles} />
          <StatCard label="Ads" value={String(profile?.active_ads_count ?? ads.length)} styles={styles} />
        </View>
        <AppFlashList
          data={ads}
          keyExtractor={(item) => String(item.id)}
          ListEmptyComponent={
            <EmptyState
              title="No active ads"
              description="This seller has no live listings right now."
              rtl={false}
            />
          }
          renderItem={({ item }) => (
            <AdCard ad={item} onPress={(ad) => navigation.navigate('AdDetails', { adId: ad.id })} showFavorite />
          )}
        />
      </ScreenState>
    </View>
  );
}

function StatCard({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof StyleSheet.create>;
}) {
  return (
    <Card variant="elevated" padding="sm" style={styles.statCard}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </Card>
  );
}
