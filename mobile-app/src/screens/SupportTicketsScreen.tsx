import React, { useCallback } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { listTickets, SupportTicket } from '../api/support';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';
import { MainStackParamList } from '../types';

export default function SupportTicketsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const loader = useCallback(() => listTickets(), []);
  const { data: items, loading, error, reload } = useAsyncLoad(loader, [] as SupportTicket[]);

  return (
    <View style={styles.container} testID="support-tickets-screen">
      <Button label="New ticket" rtl={false} onPress={() => navigation.navigate('CreateTicket')} />
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && items.length === 0}
        emptyTitle="No tickets"
        emptyDescription="Create a support ticket if you need help."
        emptyActionLabel="New ticket"
        onEmptyAction={() => navigation.navigate('CreateTicket')}
        onRetry={reload}
      >
        {items.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.row}
            onPress={() => navigation.navigate('TicketDetails', { ticketId: item.id })}
          >
            <Text style={Typography.body(palette.text, false)}>{item.subject || item.title || `Ticket #${item.id}`}</Text>
            <Text style={Typography.caption(palette.primary, false)}>{item.status || 'open'}</Text>
          </TouchableOpacity>
        ))}
      </ScreenState>
    </View>
  );
}
