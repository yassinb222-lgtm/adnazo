import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface Order {
  id: number;
  order_number: string;
  status: string;
  total_amount: number;
  created_at?: string;
}

interface Props {
  orders?: Order[];
  onSelectOrder?: (orderId: number) => void;
}

export default function OrdersScreen({ orders = [], onSelectOrder }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 8 },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 14, marginBottom: 8 },
    number: { fontSize: 14, fontWeight: '600' },
    status: { fontSize: 12, color: colors.primary, marginTop: 4, textTransform: 'capitalize' },
    total: { fontSize: 16, fontWeight: '700', marginTop: 4 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 }
  }));


  return (
    <View style={styles.container} testID="orders-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>My Orders</Text>
      <FlatList
        data={orders}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.row}
            onPress={() => onSelectOrder?.(item.id)}
            testID={`order-row-${item.id}`}
          >
            <Text style={styles.number}>{item.order_number}</Text>
            <Text style={styles.status}>{item.status}</Text>
            <Text style={styles.total}>${item.total_amount.toFixed(2)}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No orders yet</Text>}
      />
    </View>
  );
}
