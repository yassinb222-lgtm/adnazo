import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import branding from '../config/branding';

interface Props {
  orderNumber?: string;
  status?: string;
  subtotal?: number;
  tax?: number;
  shipping?: number;
  total?: number;
  trackingNumber?: string;
  items?: { name: string; quantity: number; unit_price: number }[];
}

export default function OrderDetailsScreen({
  orderNumber, status = 'Pending', subtotal = 0, tax = 0, shipping = 0,
  total = 0, trackingNumber, items = []
}: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 8 },
    number: { fontSize: 14, color: colors.textSecondary },
    status: { fontSize: 16, fontWeight: '600', color: colors.primary, marginVertical: 8 },
    tracking: { fontSize: 13, color: colors.textSecondary, marginBottom: 8 },
    section: { fontSize: 16, fontWeight: '600', marginTop: 12, marginBottom: 8 },
    item: { fontSize: 14, color: colors.textSecondary, marginBottom: 4 },
    summary: { marginTop: 20, backgroundColor: colors.card, borderRadius: 10, padding: 16 },
    total: { fontSize: 18, fontWeight: '700', marginTop: 8, color: colors.primary }
  }));


  return (
    <ScrollView style={styles.container} testID="order-details-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Order Details</Text>
      {orderNumber ? <Text style={styles.number}>{orderNumber}</Text> : null}
      <Text style={styles.status}>{status}</Text>
      {trackingNumber ? <Text style={styles.tracking}>Tracking: {trackingNumber}</Text> : null}
      <Text style={styles.section}>Items</Text>
      {items.map((item, i) => (
        <Text key={i} style={styles.item}>{item.name} × {item.quantity} — ${item.unit_price.toFixed(2)}</Text>
      ))}
      <View style={styles.summary}>
        <Text>Subtotal: ${subtotal.toFixed(2)}</Text>
        <Text>Tax: ${tax.toFixed(2)}</Text>
        <Text>Shipping: ${shipping.toFixed(2)}</Text>
        <Text style={styles.total}>Total: ${total.toFixed(2)}</Text>
      </View>
    </ScrollView>
  );
}
