import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Ad } from '../types';
import { formatSellerRating, hasSellerTrustSignals, isVerifiedAd } from '../utils/adDisplay';
import { formatDate } from '../utils/formatters';
import { VerifiedBadge } from './ui';

type Props = {
  ad: Ad;
  compact?: boolean;
  rtl?: boolean;
};

function SellerTrustRow({ ad, compact = false, rtl = true }: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);

  if (!hasSellerTrustSignals(ad)) return null;

  const ratingLabel = formatSellerRating(ad.seller_rating);
  const styles = StyleSheet.create({
    row: {
      flexDirection: rtl ? 'row-reverse' : 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: compact ? SPACING.xxs : SPACING.xs,
      marginTop: compact ? SPACING.xxs : SPACING.xs,
    },
    text: Typography.caption(palette.textSecondary, rtl),
  });

  return (
    <View style={styles.row} testID={`seller-trust-${ad.id}`}>
      {isVerifiedAd(ad) ? <VerifiedBadge kind="seller" compact rtl={rtl} /> : null}
      {ratingLabel ? <Text style={styles.text}>⭐ {ratingLabel}</Text> : null}
      {ad.review_count != null && ad.review_count > 0 ? (
        <Text style={styles.text}>({ad.review_count} reviews)</Text>
      ) : null}
      {!compact && ad.active_ads_count != null && ad.active_ads_count > 0 ? (
        <Text style={styles.text}>{ad.active_ads_count} active ads</Text>
      ) : null}
      {!compact && ad.join_date ? (
        <Text style={styles.text}>Joined {formatDate(ad.join_date)}</Text>
      ) : null}
    </View>
  );
}

export default memo(SellerTrustRow);
