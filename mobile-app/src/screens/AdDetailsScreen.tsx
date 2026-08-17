import React, { useCallback, useEffect, useMemo } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Alert } from 'react-native';import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchAdDetails } from '../store/adsSlice';
import { fetchSellerProfile } from '../store/sellersSlice';
import { fetchFollowing } from '../store/socialSlice';
import { useFavorite } from '../hooks/useFavorite';
import { submitAdReport } from '../api/reports';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { MainStackParamList, Ad } from '../types';
import { API_CONFIG } from '../utils/constants';
import { formatDate, formatNumber, formatPrice, getImageUrl } from '../utils/formatters';
import {
  callSeller,
  messageSeller,
  openWhatsAppContact,
  shareAd,
} from '../utils/marketplaceActions';
import { isVerifiedAd } from '../utils/adDisplay';
import AdCard from '../components/AdCard';
import CachedImage from '../components/CachedImage';
import AppFlashList from '../components/AppFlashList';
import SellerTrustRow from '../components/SellerTrustRow';
import FollowButton from '../components/FollowButton';
import NetworkErrorBanner from '../components/NetworkErrorBanner';
import { Skeleton, Button, Badge, VerifiedBadge, Card } from '../components/ui';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, RADIUS, SPACING } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { measureScreenRender } from '../utils/performanceMetrics';

type Props = NativeStackScreenProps<MainStackParamList, 'AdDetails'>;

export default function AdDetailsScreen({ route, navigation }: Props) {
  const { adId } = route.params;
  const dispatch = useAppDispatch();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const { selectedAd, similarAds, isLoading, error } = useAppSelector((s) => s.ads);
  const ad = selectedAd;
  const { isFavorite, toggle } = useFavorite(ad ?? adId);

  const load = useCallback(() => {
    dispatch(fetchAdDetails(adId));
    dispatch(fetchFollowing());
  }, [dispatch, adId]);

  const { refreshControl } = useRefreshControl(load, isLoading);

  useEffect(() => {
    const end = measureScreenRender('AdDetails');
    return end;
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (ad?.advertiser_id) {
      dispatch(fetchSellerProfile(ad.advertiser_id));
    }
  }, [ad?.advertiser_id, dispatch]);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: palette.backgroundSecondary },
        heroImage: { width: '100%', height: SPACING.xxxl * 6.5 },
        content: { padding: SPACING.lg, marginTop: -SPACING.lg },
        price: { ...Typography.titleLg(palette.primary, true), marginBottom: SPACING.xs },
        title: { ...Typography.title(palette.text, true), marginBottom: SPACING.sm },
        metaRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: SPACING.xs, marginBottom: SPACING.sm },
        statsRow: { flexDirection: 'row-reverse', flexWrap: 'wrap', gap: SPACING.md, marginBottom: SPACING.lg },
        stat: Typography.bodySm(palette.textSecondary, true),
        sellerRow: {
          flexDirection: 'row-reverse',
          alignItems: 'center',
          justifyContent: 'space-between',
        },
        sellerInfo: { flex: 1, alignItems: 'flex-end' },
        sellerName: Typography.bodyLg(palette.text, true),
        sectionTitle: { ...Typography.bodyLg(palette.text, true), marginBottom: SPACING.xs, marginTop: SPACING.sm },
        description: { ...Typography.body(palette.textSecondary, true) },
        actionsRow: { flexDirection: 'row-reverse', gap: SPACING.sm, marginTop: SPACING.lg },
        actionHalf: { flex: 1 },
        similarSection: { paddingBottom: SPACING.xxl },
        similarTitle: { ...Typography.bodyLg(palette.text, true), paddingHorizontal: SPACING.lg, marginBottom: SPACING.sm },
        similarList: { paddingHorizontal: SPACING.md },
      }),
    [palette]
  );

  const handleFavorite = () => {
    if (ad) toggle();
  };
  const handleShare = () => ad && shareAd(ad).catch(() => {});
  const handleWhatsApp = () => ad && openWhatsAppContact(ad, ad.seller_phone).catch(() => {});
  const handleCall = () => ad && callSeller(ad.seller_phone).catch(() => {});
  const handleMessage = () => ad && messageSeller(navigation, ad).catch(() => {});
  const handleSeller = () => {
    if (ad?.advertiser_id) {
      navigation.navigate('TrustProfile', { userId: ad.advertiser_id });
    }
  };
  const handleReport = () => {
    Alert.alert('Report ad', 'Why are you reporting this listing?', [
      { text: 'Scam', onPress: () => submitAdReport(adId, 'scam').catch(() => Alert.alert('Error', 'Could not submit report.')) },
      { text: 'Fake ad', onPress: () => submitAdReport(adId, 'fake_ad').catch(() => Alert.alert('Error', 'Could not submit report.')) },
      { text: 'Spam', onPress: () => submitAdReport(adId, 'spam').catch(() => Alert.alert('Error', 'Could not submit report.')) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  };


  const renderSimilarItem = useCallback(
    ({ item }: { item: Ad }) => (
      <AdCard ad={item} onPress={(a: Ad) => navigation.push('AdDetails', { adId: a.id })} compact showFavorite />
    ),
    [navigation]
  );

  if (error && !ad && !isLoading) {
    return (
      <ScrollView style={styles.container}>
        <NetworkErrorBanner message={error} onRetry={load} />
      </ScrollView>
    );
  }

  if (isLoading && !ad) {
    return (
      <ScrollView style={styles.container}>
        <Skeleton height={SPACING.xxxl * 6.5} radius={0} />
        <View style={{ padding: SPACING.lg, gap: SPACING.sm }}>
          <Skeleton height={SPACING.xl} radius={RADIUS.md} />
          <Skeleton height={SPACING.lg} radius={RADIUS.md} />
          <Skeleton height={SPACING.xxxl * 2} radius={RADIUS.lg} />
        </View>
      </ScrollView>
    );
  }

  if (!ad) return null;

  const imageUri = getImageUrl(API_CONFIG.BASE_URL, ad.image_url);

  return (
    <ScrollView style={styles.container} testID="ad-details-screen" refreshControl={refreshControl}>
      <CachedImage uri={imageUri} height={SPACING.xxxl * 6.5} radius={0} containerStyle={styles.heroImage} />

      <Card variant="elevated" padding="lg" style={styles.content}>
        {ad.price != null ? <Text style={styles.price}>{formatPrice(ad.price)}</Text> : null}
        <View style={{ flexDirection: 'row-reverse', alignItems: 'center', gap: SPACING.xs, marginBottom: SPACING.sm }}>
          <Text style={[styles.title, { flex: 1, marginBottom: 0 }]} testID="ad-title">{ad.title}</Text>
          {isVerifiedAd(ad) ? <VerifiedBadge kind="seller" rtl /> : null}
        </View>

        <View style={styles.metaRow}>
          {ad.category ? <Badge label={ad.category} variant="premium" rtl /> : null}
          {ad.country ? <Badge label={ad.country} variant="info" rtl /> : null}
          {ad.city ? <Badge label={ad.city} variant="info" rtl /> : null}
        </View>

        <View style={styles.statsRow}>
          {ad.views != null ? <Text style={styles.stat}>👁 {formatNumber(ad.views)} views</Text> : null}
          {ad.favorites != null ? <Text style={styles.stat}>❤️ {formatNumber(ad.favorites)} saved</Text> : null}
          {ad.created_at ? <Text style={styles.stat}>🕐 {formatDate(ad.created_at)}</Text> : null}
        </View>

        {ad.advertiser_id ? (
          <Card variant="default" padding="md" style={{ marginBottom: SPACING.lg }}>
            <TouchableOpacity style={styles.sellerRow} onPress={handleSeller} activeOpacity={0.9}>
              <Text style={Typography.bodySm(palette.primary, false)}>View profile →</Text>
              <View style={styles.sellerInfo}>
                <Text style={styles.sellerName}>{ad.seller_name ?? `Seller #${ad.advertiser_id}`}</Text>
                <SellerTrustRow ad={ad} rtl />
              </View>
            </TouchableOpacity>
            <FollowButton advertiserId={ad.advertiser_id} />
            <Button
              label="Storefront"
              variant="ghost"
              onPress={() => navigation.navigate('Store', { advertiserId: ad.advertiser_id })}
            />
          </Card>
        ) : null}

        <Text style={styles.sectionTitle}>Description</Text>
        <Text style={styles.description} testID="ad-description">{ad.description}</Text>

        <View style={styles.actionsRow}>
          <Button
            label={isFavorite ? 'Saved ✓' : 'Save ad'}
            variant="primary"
            onPress={handleFavorite}
            style={styles.actionHalf}
            testID="favorite-button"
          />
          <Button label="Share" variant="secondary" onPress={handleShare} style={styles.actionHalf} />
        </View>
        <View style={[styles.actionsRow, { marginTop: SPACING.sm }]}>
          <Button label="WhatsApp" variant="ghost" onPress={handleWhatsApp} style={styles.actionHalf} />
          <Button label="Message Seller" variant="secondary" onPress={handleMessage} style={styles.actionHalf} />
        </View>
        <View style={[styles.actionsRow, { marginTop: SPACING.sm }]}>
          <Button label="Call Seller" variant="ghost" onPress={handleCall} style={styles.actionHalf} />
          <Button label="Report" variant="danger" onPress={handleReport} style={styles.actionHalf} />
        </View>
      </Card>

      {similarAds.length > 0 ? (
        <View style={styles.similarSection}>
          <Text style={styles.similarTitle}>Similar listings</Text>
          <AppFlashList
            horizontal
            inverted
            data={similarAds}
            keyExtractor={(item) => `sim-${item.id}`}
            renderItem={renderSimilarItem}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.similarList}
          />
        </View>
      ) : null}
    </ScrollView>
  );
}
