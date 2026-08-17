import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchSellerProfile } from '../store/sellersSlice';
import { fetchFollowing } from '../store/socialSlice';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { MainStackParamList } from '../types';
import { formatDate, formatNumber } from '../utils/formatters';
import { formatSellerRating } from '../utils/adDisplay';
import { Card, VerifiedBadge, Badge, Button } from '../components/ui';
import FollowButton from '../components/FollowButton';
import branding from '../config/branding';

type Props = NativeStackScreenProps<MainStackParamList, 'TrustProfile'>;

function SellerAvatar({ name, palette }: { name: string; palette: ReturnType<typeof getPalette> }) {
  const initial = name.trim().charAt(0).toUpperCase() || '?';
  return (
    <View
      style={{
        width: SPACING.xxxl + SPACING.lg,
        height: SPACING.xxxl + SPACING.lg,
        borderRadius: RADIUS.pill,
        backgroundColor: palette.primaryLight,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: SPACING.md,
      }}
    >
      <Text style={Typography.titleLg(palette.primary, false)}>{initial}</Text>
    </View>
  );
}

export default function TrustProfileScreen({ route, navigation }: Props) {
  const userId = route.params?.userId;
  const dispatch = useAppDispatch();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const profile = useAppSelector((s) => (userId ? s.sellers.profiles[userId] : undefined));
  const loading = useAppSelector((s) => (userId ? s.sellers.loadingIds.includes(userId) : false));

  useEffect(() => {
    if (userId) {
      dispatch(fetchSellerProfile(userId));
      dispatch(fetchFollowing());
    }
  }, [userId, dispatch]);

  const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg, backgroundColor: palette.backgroundSecondary },
    brand: Typography.bodySm(palette.primary, false),
    header: { alignItems: 'center', marginBottom: SPACING.lg },
    title: { ...Typography.heading(palette.text, false), marginBottom: SPACING.xxs, textAlign: 'center' },
    subtitle: { ...Typography.body(palette.textSecondary, false), marginBottom: SPACING.sm, textAlign: 'center' },
    badgeRow: { flexDirection: 'row', justifyContent: 'center', gap: SPACING.xs, marginBottom: SPACING.md },
    statGrid: { gap: SPACING.sm },
    statRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    statLabel: Typography.bodySm(palette.textSecondary, false),
    statValue: Typography.bodyLg(palette.text, false),
    loader: { marginTop: SPACING.xxl },
  });

  const sellerName = profile?.seller_name ?? (userId ? `Seller #${userId}` : 'Seller');
  const ratingLabel = formatSellerRating(profile?.seller_rating);

  return (
    <ScrollView style={styles.container} testID="trust-profile-screen">
      <Text style={styles.brand}>{branding.appName}</Text>

      <View style={styles.header}>
        <SellerAvatar name={sellerName} palette={palette} />
        <Text style={styles.title}>{sellerName}</Text>
        <View style={styles.badgeRow}>
          {profile?.is_verified ? <VerifiedBadge kind="seller" rtl={false} /> : null}
          {ratingLabel ? <Badge label={`⭐ ${ratingLabel}`} variant="premium" rtl={false} /> : null}
        </View>
        {profile?.trust_score != null && profile.trust_score > 0 ? (
          <Text style={styles.subtitle}>Trust score: {formatNumber(profile.trust_score)}</Text>
        ) : null}
        <FollowButton advertiserId={userId} />
        {userId ? (
          <Button
            label="Storefront"
            variant="ghost"
            onPress={() => navigation.navigate('Store', { advertiserId: userId })}
          />
        ) : null}
      </View>

      {loading && !profile ? (
        <ActivityIndicator style={styles.loader} color={palette.primary} />
      ) : (
        <Card variant="elevated" padding="lg">
          <View style={styles.statGrid}>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Rating</Text>
              <Text style={styles.statValue}>{ratingLabel || '—'}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Reviews</Text>
              <Text style={styles.statValue}>{profile?.review_count ?? 0}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Active ads</Text>
              <Text style={styles.statValue}>{profile?.active_ads_count ?? 0}</Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Member since</Text>
              <Text style={styles.statValue}>
                {profile?.join_date ? formatDate(profile.join_date) : '—'}
              </Text>
            </View>
            <View style={styles.statRow}>
              <Text style={styles.statLabel}>Verified</Text>
              <Text style={styles.statValue}>{profile?.is_verified ? 'Yes' : 'No'}</Text>
            </View>
          </View>
        </Card>
      )}
    </ScrollView>
  );
}
