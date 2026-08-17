import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface Props {
  subtotal?: number;
  tax?: number;
  shipping?: number;
  discount?: number;
  total?: number;
  onPlaceOrder?: () => void;
}

export default function CheckoutScreen({
  subtotal = 0, tax = 0, shipping = 0, discount = 0, total = 0, onPlaceOrder
}: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    card: { backgroundColor: colors.card, borderRadius: 12, padding: 16, marginBottom: 16 },
    row: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
    label: { fontSize: 14, color: colors.textSecondary },
    value: { fontSize: 14, color: colors.textPrimary },
    bold: { fontWeight: '700', fontSize: 16, color: colors.primary },
    button: { backgroundColor: colors.primary, borderRadius: 10, padding: 14 },
    buttonText: { color: colors.white, textAlign: 'center', fontWeight: '600' }
  }));


  return (
    <ScrollView style={styles.container} testID="checkout-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Checkout</Text>
      <View style={styles.card}>
        <Row label="Subtotal" value={subtotal} styles={styles} />
        <Row label="Tax" value={tax} styles={styles} />
        <Row label="Shipping" value={shipping} styles={styles} />
        {discount > 0 ? <Row label="Discount" value={-discount} styles={styles} /> : null}
        <Row label="Total" value={total} bold styles={styles} />
      </View>
      <TouchableOpacity style={styles.button} onPress={onPlaceOrder} testID="place-order-btn">
        <Text style={styles.buttonText}>Place Order</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function Row({
  label,
  value,
  bold,
  styles
}: {
  label: string;
  value: number;
  bold?: boolean;
  styles: ReturnType<typeof StyleSheet.create>;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.label, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.value, bold && styles.bold]}>${Math.abs(value).toFixed(2)}</Text>
    </View>
  );
}
