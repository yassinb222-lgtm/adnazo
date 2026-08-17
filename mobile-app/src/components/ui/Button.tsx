import React from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  TouchableOpacityProps,
} from 'react-native';
import { useThemeMode } from '../../theme/useThemeColors';
import { getPalette, RADIUS, SPACING, shadowStyle } from '../../theme/designSystem';
import { Typography } from '../../theme/typography';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = TouchableOpacityProps & {
  label: string;
  variant?: ButtonVariant;
  loading?: boolean;
  rtl?: boolean;
  fullWidth?: boolean;
  style?: ViewStyle;
  labelStyle?: TextStyle;
};

export default function Button({
  label,
  variant = 'primary',
  loading = false,
  rtl = true,
  fullWidth = false,
  disabled,
  style,
  labelStyle,
  ...rest
}: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);

  const variantStyles = {
    primary: {
      container: { backgroundColor: palette.primary, borderColor: palette.primary },
      text: palette.onPrimary,
    },
    secondary: {
      container: { backgroundColor: palette.primaryLight, borderColor: palette.border },
      text: palette.primary,
    },
    ghost: {
      container: { backgroundColor: 'transparent', borderColor: palette.border },
      text: palette.text,
    },
    danger: {
      container: { backgroundColor: palette.error, borderColor: palette.error },
      text: palette.onPrimary,
    },
  }[variant];

  const styles = StyleSheet.create({
    btn: {
      paddingVertical: SPACING.sm,
      paddingHorizontal: SPACING.lg,
      borderRadius: RADIUS.lg,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: SPACING.xxxl + SPACING.xxs,
      ...(fullWidth ? { alignSelf: 'stretch' } : {}),
      ...variantStyles.container,
      ...(variant === 'primary' ? shadowStyle(isDark, undefined, 'featured') : {}),
    },
    label: Typography.bodySm(variantStyles.text, rtl),
    disabled: { opacity: 0.5 },
  });

  return (
    <TouchableOpacity
      style={[styles.btn, (disabled || loading) && styles.disabled, style]}
      disabled={disabled || loading}
      activeOpacity={0.85}
      accessibilityRole="button"
      {...rest}
    >
      {loading ? (
        <ActivityIndicator color={variantStyles.text} />
      ) : (
        <Text style={[styles.label, labelStyle]}>{label}</Text>
      )}
    </TouchableOpacity>
  );
}
