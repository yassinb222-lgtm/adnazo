import React from 'react';
import { View, StyleSheet } from 'react-native';
import LoadingSpinner from './LoadingSpinner';
import EmptyState from './EmptyState';
import NetworkErrorBanner from './NetworkErrorBanner';

type Props = {
  loading?: boolean;
  error?: string | null;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onRetry?: () => void;
  loadingMessage?: string;
  children: React.ReactNode;
};

/** Unified loading / empty / error wrapper for existing screens. */
export default function ScreenState({
  loading,
  error,
  empty,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyIcon,
  emptyActionLabel,
  onEmptyAction,
  onRetry,
  loadingMessage = 'Loading…',
  children,
}: Props) {
  if (loading) {
    return <LoadingSpinner message={loadingMessage} />;
  }
  if (error) {
    return (
      <View style={styles.fill} testID="screen-state-error">
        <NetworkErrorBanner message={error} onRetry={onRetry} />
      </View>
    );
  }
  if (empty) {
    return (
      <EmptyState
        icon={emptyIcon}
        title={emptyTitle}
        description={emptyDescription}
        actionLabel={emptyActionLabel}
        onAction={onEmptyAction}
        rtl={false}
      />
    );
  }
  return <>{children}</>;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
});
