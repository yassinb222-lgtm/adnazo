import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import Button from './ui/Button';

type Props = {
  /** Emoji or symbol for illustration area */
  icon?: string;
  title: string;
  description?: string;
  /** @deprecated use description */
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
  rtl?: boolean;
};

export default function EmptyState({
  icon = '📭',
  title,
  description,
  message,
  actionLabel,
  onAction,
  rtl = true,
}: Props) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const body = description ?? message;

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      padding: SPACING.xxl,
      minHeight: SPACING.xxxl * 4,
    },
    illustration: {
      width: SPACING.xxxl * 2,
      height: SPACING.xxxl * 2,
      borderRadius: RADIUS.full,
      backgroundColor: palette.primaryLight,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: SPACING.lg,
    },
    icon: { fontSize: SPACING.xxxl },
    title: { ...Typography.titleSm(palette.text, rtl), textAlign: 'center', marginBottom: SPACING.xs },
    body: { ...Typography.body(palette.textSecondary, rtl), textAlign: 'center', marginBottom: SPACING.lg },
    action: { minWidth: SPACING.xxxl * 4 },
  });

  return (
    <View style={styles.container} testID="empty-state">
      <View style={styles.illustration}>
        <Text style={styles.icon}>{icon}</Text>
      </View>
      <Text style={styles.title}>{title}</Text>
      {body ? <Text style={styles.body}>{body}</Text> : null}
      {actionLabel && onAction ? (
        <Button label={actionLabel} onPress={onAction} variant="primary" rtl={rtl} style={styles.action} />
      ) : null}
    </View>
  );
}
