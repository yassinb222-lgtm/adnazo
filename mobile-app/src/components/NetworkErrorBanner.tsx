import React, { memo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Button } from './ui';

type Props = {
  message?: string;
  onRetry?: () => void;
  testID?: string;
};

function NetworkErrorBanner({
  message = 'Unable to load data. Check your connection and try again.',
  onRetry,
  testID = 'network-error-banner',
}: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);

  const styles = StyleSheet.create({
    wrap: {
      backgroundColor: palette.backgroundSecondary,
      borderRadius: RADIUS.md,
      padding: SPACING.md,
      margin: SPACING.md,
      borderWidth: 1,
      borderColor: palette.error,
    },
    text: Typography.bodySm(palette.text, false),
  });

  return (
    <View style={styles.wrap} testID={testID}>
      <Text style={styles.text}>{message}</Text>
      {onRetry ? (
        <Button label="Retry" variant="secondary" onPress={onRetry} style={{ marginTop: SPACING.sm }} />
      ) : null}
    </View>
  );
}

export default memo(NetworkErrorBanner);
