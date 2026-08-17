import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { getPalette, RADIUS, SPACING } from '../../theme/designSystem';
import { Typography } from '../../theme/typography';

export type VerifiedKind = 'seller' | 'business' | 'official';

type Props = {
  kind?: VerifiedKind;
  compact?: boolean;
  rtl?: boolean;
  style?: ViewStyle;
};

const LABELS: Record<VerifiedKind, string> = {
  seller: '✓ بائع موثوق',
  business: '✓ متجر موثق',
  official: '✓ حساب رسمي',
};

export default function VerifiedBadge({ kind = 'seller', compact = false, rtl = true, style }: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);

  const styles = StyleSheet.create({
    wrap: {
      flexDirection: 'row-reverse',
      alignItems: 'center',
      alignSelf: 'flex-start',
      backgroundColor: `${palette.success}18`,
      borderWidth: 1,
      borderColor: `${palette.success}40`,
      paddingHorizontal: compact ? SPACING.xs : SPACING.sm,
      paddingVertical: compact ? SPACING.xxs : SPACING.xxs + 1,
      borderRadius: RADIUS.sm,
      gap: SPACING.xxs,
    },
    text: Typography.caption(palette.success, rtl),
    dot: {
      width: compact ? 6 : 8,
      height: compact ? 6 : 8,
      borderRadius: RADIUS.full,
      backgroundColor: palette.success,
    },
  });

  return (
    <View style={[styles.wrap, style]} accessibilityRole="text" accessibilityLabel={LABELS[kind]}>
      <View style={styles.dot} />
      <Text style={styles.text}>{compact ? '✓' : LABELS[kind]}</Text>
    </View>
  );
}
