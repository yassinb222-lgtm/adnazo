import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, ViewStyle } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { getPalette, RADIUS, SPACING } from '../../theme/designSystem';

type Props = {
  width?: number | `${number}%`;
  height: number;
  radius?: number;
  style?: ViewStyle;
};

export function Skeleton({ width = '100%', height, radius = RADIUS.md, style }: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          backgroundColor: palette.skeleton,
          opacity: pulse,
        },
        style,
      ]}
    />
  );
}

export function HomeScreenSkeleton() {
  return (
    <>
      <Skeleton height={SPACING.xxxl} radius={RADIUS.lg} style={styles.search} />
      <Skeleton height={SPACING.xxxl + SPACING.sm} radius={RADIUS.lg} style={styles.featured} />
      <Skeleton height={SPACING.xxxl * 2} radius={RADIUS.xl} style={styles.card} />
    </>
  );
}

const styles = StyleSheet.create({
  search: { marginHorizontal: SPACING.lg, marginTop: SPACING.lg },
  featured: { marginHorizontal: SPACING.lg, marginTop: SPACING.xl },
  card: { marginHorizontal: SPACING.lg, marginTop: SPACING.xl },
});
