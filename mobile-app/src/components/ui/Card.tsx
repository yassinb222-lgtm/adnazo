import React from 'react';
import { View, StyleSheet, ViewStyle, ViewProps } from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { getPalette, RADIUS, SPACING, shadowStyle } from '../../theme/designSystem';

export type CardVariant = 'default' | 'elevated' | 'featured';

type Props = ViewProps & {
  variant?: CardVariant;
  padding?: keyof typeof SPACING | number;
  style?: ViewStyle;
  children: React.ReactNode;
};

export default function Card({ variant = 'default', padding = 'md', style, children, ...rest }: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);

  const pad = typeof padding === 'number' ? padding : SPACING[padding];

  const styles = StyleSheet.create({
    base: {
      backgroundColor: palette.card,
      borderRadius: variant === 'featured' ? RADIUS.xxl : RADIUS.lg,
      padding: pad,
      borderWidth: isDark ? 1 : 0,
      borderColor: palette.border,
      overflow: 'hidden',
    },
    elevated: shadowStyle(isDark),
    featured: {
      ...shadowStyle(isDark, undefined, 'featured'),
      borderWidth: isDark ? 1 : 0,
      borderColor: palette.border,
    },
  });

  return (
    <View
      style={[
        styles.base,
        variant === 'elevated' && styles.elevated,
        variant === 'featured' && styles.featured,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}
