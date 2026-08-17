import React, { memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, RADIUS, SPACING, shadowStyle } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Ad } from '../types';
import { truncateText, formatNumber, getImageUrl } from '../utils/formatters';
import { API_CONFIG } from '../utils/constants';
import { useAdSellerTrust } from '../hooks/useAdSellerTrust';
import { useFavorite } from '../hooks/useFavorite';
import CachedImage from './CachedImage';
import SellerTrustRow from './SellerTrustRow';
import { Badge } from './ui';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { toggleComparison } from '../store/socialSlice';

interface Props {
  ad: Ad;
  onPress: (ad: Ad) => void;
  compact?: boolean;
  showFavorite?: boolean;
}

function AdCard({ ad, onPress, compact = false, showFavorite = false }: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const sh = shadowStyle(isDark);
  const enrichedAd = useAdSellerTrust(ad);
  const { isFavorite, toggle } = useFavorite(enrichedAd);
  const dispatch = useAppDispatch();
  const inCompare = useAppSelector((s) => s.social.comparisonIds.includes(enrichedAd.id));
  const imageUri = getImageUrl(API_CONFIG.BASE_URL, enrichedAd.image_thumbnail || enrichedAd.image_url);

  const styles = StyleSheet.create({
    card: {
      backgroundColor: palette.card,
      borderRadius: RADIUS.md,
      overflow: 'hidden',
      marginBottom: SPACING.sm,
      ...sh,
    },
    compact: { width: 160, marginRight: SPACING.sm },
    imageWrap: { position: 'relative' },
    favBtn: {
      position: 'absolute',
      top: SPACING.xs,
      right: SPACING.xs,
      zIndex: 2,
      padding: SPACING.xxs,
    },
    favIcon: { fontSize: 18 },
    content: { padding: SPACING.sm },
    titleRow: {
      flexDirection: 'row-reverse',
      alignItems: 'center',
      gap: SPACING.xxs,
      marginBottom: SPACING.xxs,
    },
    title: { flex: 1 },
    meta: {
      flexDirection: 'row-reverse',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: SPACING.xs,
    },
  });

  return (
    <TouchableOpacity
      style={[styles.card, compact && styles.compact]}
      onPress={() => onPress(enrichedAd)}
      testID={`ad-card-${enrichedAd.id}`}
      accessibilityRole="button"
    >
      <View style={styles.imageWrap}>
        <CachedImage uri={imageUri} height={140} radius={0} />
        {showFavorite ? (
          <TouchableOpacity
            style={styles.favBtn}
            onPress={(e) => {
              e.stopPropagation?.();
              toggle();
            }}
            testID={`favorite-ad-${enrichedAd.id}`}
          >
            <Text style={styles.favIcon}>{isFavorite ? '❤️' : '🤍'}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={[styles.favBtn, { left: SPACING.xs, right: undefined }]}
          onPress={(e) => {
            e.stopPropagation?.();
            dispatch(toggleComparison(enrichedAd.id));
          }}
          testID={`compare-ad-${enrichedAd.id}`}
        >
          <Text style={styles.favIcon}>{inCompare ? '⚖️' : '➕'}</Text>
        </TouchableOpacity>
      </View>
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, Typography.body(palette.text, true)]} numberOfLines={2}>
            {enrichedAd.title}
          </Text>
        </View>
        {!compact && enrichedAd.description ? (
          <Text style={Typography.bodySm(palette.textSecondary, true)} numberOfLines={2}>
            {truncateText(enrichedAd.description, 80)}
          </Text>
        ) : null}
        <SellerTrustRow ad={enrichedAd} compact={compact} rtl />
        <View style={styles.meta}>
          {enrichedAd.category ? <Badge label={enrichedAd.category} variant="premium" rtl /> : null}
          {enrichedAd.views != null ? (
            <Text style={Typography.caption(palette.textSecondary, false)}>
              {formatNumber(enrichedAd.views)} views
            </Text>
          ) : null}
        </View>
      </View>
    </TouchableOpacity>
  );
}

export default memo(AdCard);
