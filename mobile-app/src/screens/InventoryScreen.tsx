import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import branding from '../config/branding';

interface InventoryItem {
  id: number;
  name: string;
  quantity: number;
  status: string;
}

interface Props {
  items?: InventoryItem[];
  lowStockCount?: number;
}

export default function InventoryScreen({ items = [], lowStockCount = 0 }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 8 },
    alert: { color: '#e74c3c', marginBottom: 8, fontWeight: '600' },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 8 },
    name: { fontSize: 16, fontWeight: '600' },
    qty: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
    status: { fontSize: 12, color: colors.success, marginTop: 4, textTransform: 'capitalize' },
    outOfStock: { color: '#e74c3c' },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 }
  }));


  return (
    <View style={styles.container} testID="inventory-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Inventory</Text>
      {lowStockCount > 0 ? (
        <Text style={styles.alert}>{lowStockCount} low stock alert(s)</Text>
      ) : null}
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.row} testID={`inventory-item-${item.id}`}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.qty}>Qty: {item.quantity}</Text>
            <Text style={[styles.status, item.status === 'out_of_stock' && styles.outOfStock]}>
              {item.status.replace('_', ' ')}
            </Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No inventory items</Text>}
      />
    </View>
  );
}
