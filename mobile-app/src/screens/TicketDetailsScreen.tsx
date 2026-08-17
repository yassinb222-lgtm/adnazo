import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, StyleSheet, FlatList, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { listTickets, replyToTicket, SupportTicket } from '../api/support';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Button } from '../components/ui';
import { MainStackParamList } from '../types';

type Props = NativeStackScreenProps<MainStackParamList, 'TicketDetails'>;

export default function TicketDetailsScreen({ route }: Props) {
  const { ticketId } = route.params;
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [ticket, setTicket] = useState<SupportTicket | null>(null);
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    listTickets().then((rows) => setTicket(rows.find((t) => t.id === ticketId) || null)).catch(() => setTicket(null));
  }, [ticketId]);

  useEffect(() => { load(); }, [load]);

  const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg, backgroundColor: palette.backgroundSecondary },
    input: {
      borderWidth: 1, borderColor: palette.border, borderRadius: RADIUS.md,
      padding: SPACING.md, color: palette.text, backgroundColor: palette.card, marginVertical: SPACING.sm
    },
    bubble: { backgroundColor: palette.card, borderRadius: RADIUS.md, padding: SPACING.sm, marginBottom: SPACING.xs }
  });

  const replies = ticket?.replies || [];

  return (
    <View style={styles.container} testID="ticket-details-screen">
      <Text style={Typography.title(palette.text, false)}>{ticket?.subject || ticket?.title || `Ticket #${ticketId}`}</Text>
      {ticket?.message ? <Text style={Typography.body(palette.textSecondary, false)}>{ticket.message}</Text> : null}
      <FlatList
        data={replies}
        keyExtractor={(item, i) => String(item.id || i)}
        renderItem={({ item }) => (
          <View style={styles.bubble}>
            <Text style={Typography.body(palette.text, false)}>{item.message || item.body}</Text>
          </View>
        )}
      />
      <TextInput style={styles.input} placeholder="Reply" value={reply} onChangeText={setReply} placeholderTextColor={palette.textSecondary} />
      <Button
        label="Send reply"
        loading={saving}
        onPress={async () => {
          if (!reply.trim()) return;
          setSaving(true);
          try {
            await replyToTicket(ticketId, reply.trim());
            setReply('');
            load();
          } catch (err) {
            Alert.alert('Support', err instanceof Error ? err.message : 'Reply failed');
          } finally {
            setSaving(false);
          }
        }}
      />
    </View>
  );
}
