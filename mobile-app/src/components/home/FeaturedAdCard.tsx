import React, { useState, memo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
  FlatList,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import CachedImage from '../CachedImage';
import { Badge } from '../ui';
import { Ad } from '../../types';
import { useThemeMode } from '../../theme/useThemeColors';
import { formatPrice, getAdLocation, getImageUrl } from '../../utils/formatters';
import { API_CONFIG } from '../../utils/constants';
import { usePressScale } from './usePressScale';
import { getHomeTheme, HOME_LAYOUT, shadowStyle } from './homeLayout';

const F = HOME_LAYOUT.featured;
const CARD_WIDTH = HOME_LAYOUT.contentWidth;
const A = HOME_LAYOUT.animation;

type Props = {
  ads: Ad[];
  onPress: (ad: Ad) => void;
};

function resolveImage(ad: Ad): string | undefined {
  const uri = ad.image_thumbnail || ad.image_url;
  return getImageUrl(API_CONFIG.BASE_URL, uri);
}

function FeaturedCardItemInner({ ad, onPress }: { ad: Ad; onPress: (ad: Ad) => void }) {
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);
  const sh = shadowStyle(isDark);
  const { scale, pressIn, pressOut } = usePressScale(A.cardPressScale, A.cardPressDuration);

  const styles = StyleSheet.create({
    card: {
      width: CARD_WIDTH,
      backgroundColor: theme.colors.card,
      borderRadius: F.cardRadius,
      overflow: 'hidden',
      borderWidth: isDark ? HOME_LAYOUT.glass.search.borderWidth : 0,
      borderColor: theme.colors.border,
      ...sh,
    },
    imageWrap: { position: 'relative' },
    image: { width: '100%', height: F.imageHeight },
    placeholder: {
      backgroundColor: theme.colors.backgroundSecondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    placeholderText: { color: theme.colors.textSecondary, fontSize: F.location.size },
    featuredBadge: {
      position: 'absolute',
      top: F.badge.offset,
      right: F.badge.offset,
      backgroundColor: theme.colors.badgeBg,
      paddingHorizontal: F.badge.paddingH,
      paddingVertical: F.badge.paddingV,
      borderRadius: F.badge.radius,
      borderWidth: isDark ? HOME_LAYOUT.glass.headerIcon.borderWidth : 0,
      borderColor: theme.colors.border,
    },
    featuredBadgeText: {
      color: theme.colors.primary,
      fontSize: F.badge.fontSize,
      fontWeight: F.badge.weight,
      writingDirection: 'rtl',
    },
    body: { paddingHorizontal: F.body.paddingH, paddingVertical: F.body.paddingV },
    title: {
      fontSize: F.title.size,
      fontWeight: F.title.weight,
      lineHeight: F.title.lineHeight,
      color: theme.colors.text,
      textAlign: 'right',
      writingDirection: 'rtl',
      marginBottom: F.title.marginBottom,
    },
    price: {
      fontSize: F.price.size,
      fontWeight: F.price.weight,
      color: theme.colors.primary,
      textAlign: 'right',
      writingDirection: 'rtl',
      marginBottom: F.price.marginBottom,
    },
    location: {
      fontSize: F.location.size,
      fontWeight: F.location.weight,
      color: theme.colors.textSecondary,
      textAlign: 'right',
      writingDirection: 'rtl',
    },
  });

  const imageUri = resolveImage(ad);

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <TouchableOpacity style={styles.card} onPress={() => onPress(ad)} onPressIn={pressIn} onPressOut={pressOut} activeOpacity={1}>
        <View style={styles.imageWrap}>
          <CachedImage uri={imageUri} height={F.imageHeight} radius={0} />
          <View style={styles.featuredBadge}>
            <Badge label={F.badge.text} variant="premium" rtl />
          </View>
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>
            {ad.title}
          </Text>
          <Text style={styles.price}>{formatPrice(ad.price)}</Text>
          <Text style={styles.location}>📍 {getAdLocation(ad)}</Text>
        </View>
      </TouchableOpacity>
    </Animated.View>
  );
}

const FeaturedCardItem = memo(FeaturedCardItemInner);

function FeaturedAdCardInner({ ads, onPress }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const { isDark } = useThemeMode();
  const theme = getHomeTheme(isDark);

  const styles = StyleSheet.create({
    wrap: {
      marginTop: F.marginTop,
      paddingHorizontal: HOME_LAYOUT.screenPaddingH,
    },
    dotsRow: {
      flexDirection: 'row',
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: F.dots.marginTop,
      gap: F.dots.gap,
    },
    dot: {
      width: F.dots.size,
      height: F.dots.size,
      borderRadius: F.dots.size / 2,
      backgroundColor: theme.colors.primary,
      opacity: F.dots.inactiveOpacity,
    },
    dotActive: {
      width: F.dots.activeWidth,
      height: F.dots.size,
      borderRadius: F.dots.activeRadius,
      backgroundColor: theme.colors.primary,
      opacity: 1,
    },
  });

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const raw = Math.round(x / CARD_WIDTH);
    const index = Math.max(0, Math.min(ads.length - 1, ads.length - 1 - raw));
    if (index !== activeIndex) setActiveIndex(index);
  };

  if (!ads.length) return null;

  return (
    <View style={styles.wrap}>
      <FlatList
        data={ads}
        horizontal
        inverted
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(item) => `featured-${item.id}`}
        renderItem={({ item }) => <FeaturedCardItem ad={item} onPress={onPress} />}
        onScroll={onScroll}
        scrollEventThrottle={16}
        snapToInterval={CARD_WIDTH}
        decelerationRate="fast"
        getItemLayout={(_, index) => ({ length: CARD_WIDTH, offset: CARD_WIDTH * index, index })}
      />
      <View style={styles.dotsRow}>
        {(ads.length > 1 ? ads : [ads[0]]).map((ad, i) => (
          <View key={ad.id} style={i === activeIndex ? styles.dotActive : styles.dot} />
        ))}
      </View>
    </View>
  );
}

export default memo(FeaturedAdCardInner);
