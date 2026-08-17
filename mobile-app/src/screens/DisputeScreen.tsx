import React from 'react';
import { useThemedStyles, useThemeColors } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import branding from '../config/branding';

interface Dispute {
  id: number;
  status: string;
  category?: string;
  description?: string;
  created_at?: string;
}

interface Props {
  disputes?: Dispute[];
}

export default function DisputeScreen({ disputes = [] }: Props) {
  const themeColors = useThemeColors();
  const statusColors: Record<string, string> = {
    open: themeColors.warning,
    escalated: themeColors.error,
    resolved: themeColors.success,
    closed: '#6b7280'
  };

  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 20, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 24, fontWeight: '700', marginVertical: 8 },
    subtitle: { fontSize: 14, color: colors.textSecondary, marginBottom: 16 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 },
    card: { backgroundColor: colors.card, borderRadius: 10, padding: 16, marginBottom: 10 },
    row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
    id: { fontWeight: '700' },
    status: { fontWeight: '600', textTransform: 'capitalize' },
    category: { fontSize: 12, color: colors.primary, marginBottom: 4 },
    desc: { fontSize: 14, color: colors.textSecondary }
  }));


  return (
    <View style={styles.container} testID="dispute-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Disputes</Text>
      <Text style={styles.subtitle}>{branding.defaultNotificationTitle} Dispute Center</Text>
      <FlatList
        data={disputes}
        keyExtractor={(item) => String(item.id)}
        ListEmptyComponent={<Text style={styles.empty}>No disputes</Text>}
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.row}>
              <Text style={styles.id}>#{item.id}</Text>
              <Text style={[styles.status, { color: statusColors[item.status] || themeColors.textPrimary }]}>
                {item.status}
              </Text>
            </View>
            {item.category ? <Text style={styles.category}>{item.category}</Text> : null}
            {item.description ? <Text style={styles.desc}>{item.description}</Text> : null}
          </View>
        )}
      />
    </View>
  );
}
