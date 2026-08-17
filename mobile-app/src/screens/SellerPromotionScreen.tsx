import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface Promotion {
  promotion_type: string;
  price_paid: number;
  expires_at?: string;
}

interface Props {
  promotions?: Promotion[];
  onPurchase?: (type: string) => void;
}

export default function SellerPromotionScreen({ promotions = [], onPurchase }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    card: { backgroundColor: colors.card, borderRadius: 10, padding: 16, marginBottom: 10, flexDirection: 'row', justifyContent: 'space-between' },
    cardTitle: { fontSize: 16, fontWeight: '600' },
    price: { fontSize: 16, color: colors.primary, fontWeight: '700' },
    section: { fontSize: 16, fontWeight: '600', marginTop: 16, marginBottom: 8 },
    active: { fontSize: 14, color: colors.textSecondary, marginBottom: 4 }
  }));


  const types = [
    { id: 'featured_store', label: 'Featured Store', price: 29.99 },
    { id: 'premium_badge', label: 'Premium Badge', price: 19.99 },
    { id: 'homepage', label: 'Homepage Placement', price: 49.99 }
  ];

  return (
    <ScrollView style={styles.container} testID="seller-promotion-screen">
      <Text style={styles.brand}>{branding.appName} Promotions</Text>
      <Text style={styles.title}>Boost Your Store</Text>
      {types.map(t => (
        <TouchableOpacity key={t.id} style={styles.card} onPress={() => onPurchase?.(t.id)} testID={`promo-${t.id}`}>
          <Text style={styles.cardTitle}>{t.label}</Text>
          <Text style={styles.price}>${t.price.toFixed(2)}</Text>
        </TouchableOpacity>
      ))}
      {promotions.length > 0 ? <Text style={styles.section}>Active Promotions</Text> : null}
      {promotions.map((p, i) => (
        <Text key={i} style={styles.active}>{p.promotion_type} — ${p.price_paid}</Text>
      ))}
    </ScrollView>
  );
}
