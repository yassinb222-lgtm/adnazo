import React, { useCallback, useEffect } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { fetchInbox, markInboxRead } from '../store/notificationsSlice';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';

export default function NotificationsScreen() {
  const dispatch = useAppDispatch();
  const { inbox, unreadCount, isLoading, error } = useAppSelector((s) => s.notifications);
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);

  const load = useCallback(() => { dispatch(fetchInbox()); }, [dispatch]);
  useEffect(() => { load(); }, [load]);

  return (
    <View style={styles.container} testID="notifications-screen">
      {unreadCount > 0 ? (
        <Button label="Mark all read" variant="ghost" rtl={false} onPress={() => dispatch(markInboxRead())} />
      ) : null}
      <ScreenState
        loading={isLoading && inbox.length === 0}
        error={error}
        empty={!isLoading && inbox.length === 0}
        emptyTitle="No notifications"
        emptyDescription="Updates about your ads, orders, and messages will appear here."
        onRetry={load}
      >
        {inbox.map((item) => (
          <TouchableOpacity key={item.id} style={styles.row}>
            <Text style={Typography.body(palette.text, false)}>{item.title || 'Notification'}</Text>
            <Text style={Typography.bodySm(palette.textSecondary, false)}>{item.body}</Text>
          </TouchableOpacity>
        ))}
      </ScreenState>
    </View>
  );
}
