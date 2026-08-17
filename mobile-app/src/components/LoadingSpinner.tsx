import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { useThemeColors, useThemedStyles } from '../theme/useThemeColors';
import { SPACING } from '../theme/designSystem';
import { Typography } from '../theme/typography';

interface Props {
  message?: string;
  size?: 'small' | 'large';
}

export default function LoadingSpinner({ message, size = 'large' }: Props) {
  const colors = useThemeColors();
  const styles = useThemedStyles((c) => StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: SPACING.xl,
      backgroundColor: c.backgroundSecondary
    },
    message: { ...Typography.bodySm(c.textSecondary, false), marginTop: SPACING.sm }
  }));

  return (
    <View style={styles.container} testID="loading-spinner">
      <ActivityIndicator size={size} color={colors.primary} />
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}
