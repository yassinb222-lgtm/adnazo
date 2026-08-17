import React, { useState, memo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ImageStyle,
  ViewStyle,
  ImageResizeMode,
  ImageSourcePropType,
} from 'react-native';
import FastImage from 'react-native-fast-image';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, RADIUS } from '../theme/designSystem';
import { Skeleton } from './ui/Skeleton';
import { endMeasure, recordImageLoad, startMeasure } from '../utils/performanceMetrics';

/**
 * Production image wrapper — FastImage disk/memory cache with skeleton + error fallback.
 */
type Props = {
  uri?: string | null;
  source?: ImageSourcePropType;
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  resizeMode?: ImageResizeMode;
  style?: ImageStyle;
  containerStyle?: ViewStyle;
  placeholder?: React.ReactNode;
  errorFallback?: React.ReactNode;
  showLoadingSkeleton?: boolean;
  accessibilityLabel?: string;
};

const RESIZE_MAP: Record<ImageResizeMode, keyof typeof FastImage.resizeMode> = {
  cover: 'cover',
  contain: 'contain',
  stretch: 'stretch',
  center: 'center',
  repeat: 'cover',
};

function CachedImageComponent({
  uri,
  source,
  width = '100%',
  height,
  radius = 0,
  resizeMode = 'cover',
  style,
  containerStyle,
  placeholder,
  errorFallback,
  showLoadingSkeleton = true,
  accessibilityLabel,
}: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [loading, setLoading] = useState(Boolean(uri));
  const [error, setError] = useState(false);

  const remoteUri =
    uri ??
    (source && typeof source === 'object' && 'uri' in source ? source.uri : undefined);

  const styles = StyleSheet.create({
    container: {
      width,
      height,
      borderRadius: radius,
      overflow: 'hidden',
      backgroundColor: palette.backgroundSecondary,
    },
    image: {
      width: '100%',
      height: '100%',
      borderRadius: radius,
    },
    fallback: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: palette.backgroundSecondary,
    },
  });

  const handleLoadStart = useCallback(() => {
    setLoading(true);
    setError(false);
    if (remoteUri) {
      startMeasure(`image:${remoteUri}`);
    }
  }, [remoteUri]);

  const handleLoadEnd = useCallback(() => {
    setLoading(false);
    if (remoteUri) {
      const durationMs = endMeasure(`image:${remoteUri}`);
      recordImageLoad(remoteUri, durationMs, true);
    }
  }, [remoteUri]);

  const handleError = useCallback(() => {
    setLoading(false);
    setError(true);
    if (remoteUri) {
      const durationMs = endMeasure(`image:${remoteUri}`);
      recordImageLoad(remoteUri, durationMs, false);
    }
  }, [remoteUri]);

  if (!remoteUri && !source) {
    return (
      <View style={[styles.container, containerStyle]}>
        {placeholder ?? <View style={styles.fallback} />}
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, containerStyle]}>
        {errorFallback ?? <View style={styles.fallback} />}
      </View>
    );
  }

  const fastSource =
    remoteUri != null
      ? {
          uri: remoteUri,
          priority: FastImage.priority.normal,
          cache: FastImage.cacheControl.immutable,
        }
      : (source as number);

  return (
    <View style={[styles.container, containerStyle]}>
      {loading && showLoadingSkeleton ? (
        <Skeleton
          width="100%"
          height={height ?? RADIUS.xxl * 4}
          radius={radius}
          style={StyleSheet.absoluteFillObject}
        />
      ) : null}
      <FastImage
        source={fastSource}
        style={[styles.image, style]}
        resizeMode={FastImage.resizeMode[RESIZE_MAP[resizeMode] ?? 'cover']}
        accessibilityLabel={accessibilityLabel}
        onLoadStart={handleLoadStart}
        onLoad={handleLoadEnd}
        onLoadEnd={handleLoadEnd}
        onError={handleError}
      />
    </View>
  );
}

export default memo(CachedImageComponent);
