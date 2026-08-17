import React, { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';

/** Standard pull-to-refresh pattern for list/scroll screens. */
export function useRefreshControl(refreshFn: () => void | Promise<void>, externalRefreshing?: boolean) {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [internalRefreshing, setInternalRefreshing] = useState(false);
  const refreshing = externalRefreshing ?? internalRefreshing;

  const refresh = useCallback(async () => {
    setInternalRefreshing(true);
    try {
      await refreshFn();
    } finally {
      setInternalRefreshing(false);
    }
  }, [refreshFn]);

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refresh}
      tintColor={palette.primary}
      colors={[palette.primary]}
      progressBackgroundColor={palette.card}
    />
  );

  return { refreshControl, refreshing, refresh };
}
