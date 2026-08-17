import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface CartItem {
  id: number;
  name: string;
  quantity: number;
  unit_price: number;
  store_id?: number;
}

interface Props {
  items?: CartItem[];
  subtotal?: number;
  onCheckout?: () => void;
}

export default function CartScreen({ items = [], subtotal = 0, onCheckout }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 8 },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 8 },
    name: { fontSize: 16, fontWeight: '600' },
    detail: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 },
    subtotal: { fontSize: 18, fontWeight: '700', marginVertical: 12 },
    button: { backgroundColor: colors.primary, borderRadius: 10, padding: 14 },
    buttonText: { color: colors.white, textAlign: 'center', fontWeight: '600' }
  }));


  return (
    <View style={styles.container} testID="cart-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Shopping Cart</Text>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.row} testID={`cart-item-${item.id}`}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.detail}>Qty: {item.quantity} × ${item.unit_price.toFixed(2)}</Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>Your cart is empty</Text>}
      />
      <Text style={styles.subtotal}>Subtotal: ${subtotal.toFixed(2)}</Text>
      <TouchableOpacity style={styles.button} onPress={onCheckout} testID="checkout-btn">
        <Text style={styles.buttonText}>Proceed to Checkout</Text>
      </TouchableOpacity>
    </View>
  );
}
