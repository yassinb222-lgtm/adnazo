import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { getPalette, RADIUS, SPACING } from '../../theme/designSystem';
import { Typography } from '../../theme/typography';

export type BadgeVariant = 'success' | 'warning' | 'info' | 'premium';

type Props = {
  label: string;
  variant?: BadgeVariant;
  rtl?: boolean;
  style?: ViewStyle;
};

export default function Badge({ label, variant = 'info', rtl = true, style }: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);

  const variantColors = {
    success: { bg: `${palette.success}20`, text: palette.success },
    warning: { bg: `${palette.warning}20`, text: palette.warning },
    info: { bg: `${palette.info}20`, text: palette.info },
    premium: { bg: palette.primaryLight, text: palette.primary },
  }[variant];

  const styles = StyleSheet.create({
    wrap: {
      alignSelf: 'flex-start',
      backgroundColor: variantColors.bg,
      paddingHorizontal: SPACING.sm,
      paddingVertical: SPACING.xxs,
      borderRadius: RADIUS.sm,
    },
    text: Typography.caption(variantColors.text, rtl),
  });

  return (
    <View style={[styles.wrap, style]}>
      <Text style={styles.text}>{label}</Text>
    </View>
  );
}
