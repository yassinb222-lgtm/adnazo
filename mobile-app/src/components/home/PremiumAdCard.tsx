import React, { useRef, memo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Animated } from 'react-native';
import { Ad } from '../../types';
import { useThemeMode } from '../../theme/useThemeColors';
import { formatPrice, formatRelativeTimeAr, getAdLocation, getImageUrl } from '../../utils/formatters';
import { API_CONFIG } from '../../utils/constants';
import { useAdSellerTrust } from '../../hooks/useAdSellerTrust';
import { useFavorite } from '../../hooks/useFavorite';
import { usePressScale } from './usePressScale';
import { SHADOW } from '../../theme/designSystem';
import { getHomeTheme, HOME_LAYOUT, shadowStyle } from './homeLayout';
import CachedImage from '../CachedImage';
import SellerTrustRow from '../SellerTrustRow';

const L = HOME_LAYOUT.latest.card;
const O = L.overlay;
const A = HOME_LAYOUT.animation;

type Props = {
  ad: Ad;
  index?: number;
  onPress: (ad: Ad) => void;
};

function resolveImage(ad: Ad): string | undefined {
  const uri = ad.image_thumbnail || ad.image_url;
  return getImageUrl(API_CONFIG.BASE_URL, uri);
}

export default memo(function PremiumAdCard({ ad, index = 0, onPress }: Props) {
  const enrichedAd = useAdSellerTrust(ad);
  const { isFavorite, toggle } = useFavorite(enrichedAd);
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const sh = shadowStyle(isDark);
  const { scale, pressIn, pressOut } = usePressScale(A.cardPressScale, A.cardPressDuration);
  const glow = useRef(new Animated.Value(0)).current;
  const favScale = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    pressIn();
    if (isDark) {
      Animated.timing(glow, { toValue: 1, duration: A.tabChangeDuration, useNativeDriver: false }).start();
    }
  };

  const handlePressOut = () => {
    pressOut();
    if (isDark) {
      Animated.timing(glow, { toValue: 0, duration: A.tabChangeDuration, useNativeDriver: false }).start();
    }
  };

  const borderColor = glow.interpolate({
    inputRange: [0, 1],
    outputRange: ['rgba(108,77,255,0.18)', 'rgba(108,77,255,0.5)'],
  });

  const shadowOpacity = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [sh.shadowOpacity as number, SHADOW.dark.opacity],
  });

  const styles = StyleSheet.create({
    card: {
      width: L.width,
      marginLeft: L.gap,
      backgroundColor: theme.colors.card,
      borderRadius: L.radius,
      overflow: 'hidden',
      borderWidth: isDark ? HOME_LAYOUT.glass.search.borderWidth : 0,
      ...sh,
    },
    imageOuter: { padding: L.image.padding, paddingBottom: 0 },
    imageFrame: { position: 'relative' },
    imageInner: {
      width: '100%',
      height: L.image.height,
      borderRadius: L.image.radius,
    },
    favBtn: {
      position: 'absolute',
      top: O.fav.offset,
      right: O.fav.offset,
      width: O.fav.size,
      height: O.fav.size,
      borderRadius: O.fav.radius,
      backgroundColor: theme.colors.badgeBg,
      alignItems: 'center',
      justifyContent: 'center',
      ...shadowStyle(isDark, 2),
    },
    favIcon: { fontSize: O.fav.iconSize },
    timeBadge: {
      position: 'absolute',
      bottom: O.time.offset,
      left: O.time.offset,
      backgroundColor: theme.colors.overlay,
      paddingHorizontal: O.time.paddingH,
      paddingVertical: O.time.paddingV,
      borderRadius: O.time.radius,
    },
    timeText: {
      color: theme.colors.text,
      fontSize: O.time.fontSize,
      fontWeight: O.time.weight,
      writingDirection: 'rtl',
    },
    body: {
      paddingHorizontal: L.body.paddingH,
      paddingTop: L.body.paddingTop,
      paddingBottom: L.body.paddingBottom,
    },
    categoryBadge: {
      alignSelf: 'flex-end',
      backgroundColor: theme.colors.primaryLight,
      paddingHorizontal: L.category.paddingH,
      paddingVertical: L.category.paddingV,
      borderRadius: L.category.radius,
      marginBottom: L.category.marginBottom,
    },
    categoryText: {
      color: theme.colors.primary,
      fontSize: L.category.fontSize,
      fontWeight: L.category.weight,
    },
    titleRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: L.category.paddingH, marginBottom: L.title.marginBottom },
    title: {
      flex: 1,
      fontSize: L.title.size,
      fontWeight: L.title.weight,
      lineHeight: L.title.lineHeight,
      color: theme.colors.text,
      textAlign: 'right',
      writingDirection: 'rtl',
      minHeight: L.title.minHeight,
    },
    price: {
      fontSize: L.price.size,
      fontWeight: L.price.weight,
      color: theme.colors.primary,
      textAlign: 'right',
      writingDirection: 'rtl',
      marginBottom: L.price.marginBottom,
    },
    location: {
      fontSize: L.location.size,
      fontWeight: L.location.weight,
      color: theme.colors.textSecondary,
      textAlign: 'right',
      writingDirection: 'rtl',
    },
  });

  const imageUri = resolveImage(enrichedAd);
  const timeLabel = formatRelativeTimeAr(enrichedAd.created_at, index);

  const handleFavorite = () => {
    Animated.sequence([
      Animated.timing(favScale, { toValue: 1.2, duration: A.favBounceDuration, useNativeDriver: true }),
      Animated.timing(favScale, { toValue: 1, duration: A.favBounceDuration, useNativeDriver: true }),
    ]).start();
    toggle();
  };

  return (
    <Animated.View
      style={[styles.card, { borderColor: isDark ? borderColor : 'transparent', shadowOpacity: isDark ? shadowOpacity : sh.shadowOpacity }]}
    >
      <Animated.View style={{ transform: [{ scale }] }}>
        <TouchableOpacity onPress={() => onPress(enrichedAd)} onPressIn={handlePressIn} onPressOut={handlePressOut} activeOpacity={1}>
          <View style={styles.imageOuter}>
            <View style={styles.imageFrame}>
              <CachedImage uri={imageUri} height={L.image.height} radius={L.image.radius} containerStyle={styles.imageInner} />
              <TouchableOpacity style={styles.favBtn} onPress={handleFavorite} activeOpacity={0.9} testID={`premium-fav-${enrichedAd.id}`}>
                <Animated.Text style={[styles.favIcon, { transform: [{ scale: favScale }] }]}>
                  {isFavorite ? '❤️' : '🤍'}
                </Animated.Text>
              </TouchableOpacity>
              <View style={styles.timeBadge}>
                <Text style={styles.timeText}>{timeLabel}</Text>
              </View>
            </View>
          </View>
          <View style={styles.body}>
            {enrichedAd.category ? (
              <View style={styles.categoryBadge}>
                <Text style={styles.categoryText}>{enrichedAd.category}</Text>
              </View>
            ) : null}
            <View style={styles.titleRow}>
              <Text style={styles.title} numberOfLines={2}>
                {enrichedAd.title}
              </Text>
            </View>
            <SellerTrustRow ad={enrichedAd} compact rtl />
            <Text style={styles.price}>{formatPrice(enrichedAd.price)}</Text>
            <Text style={styles.location}>📍 {getAdLocation(enrichedAd)}</Text>
          </View>
        </TouchableOpacity>
      </Animated.View>
    </Animated.View>
  );
});
