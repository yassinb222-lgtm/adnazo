import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useThemedStyles } from '../theme/useThemeColors';
import branding from '../config/branding';

interface Props {
  storeName?: string;
  slug?: string;
  description?: string;
  trustScore?: number;
  rating?: number;
  isVerified?: boolean;
}

export default function StoreScreen({
  storeName = 'My Store',
  slug,
  description,
  trustScore = 50,
  rating = 0,
  isVerified = false
}: Props) {
  const styles = useThemedStyles((c) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.backgroundSecondary },
    banner: { backgroundColor: c.primary, padding: 24 },
    brand: { color: 'rgba(255,255,255,0.8)', fontSize: 12, fontWeight: '600' },
    title: { color: c.white, fontSize: 26, fontWeight: '700', marginTop: 4 },
    slug: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 },
    badge: { margin: 16, color: c.primary, fontWeight: '700' },
    description: { paddingHorizontal: 16, color: c.textSecondary, lineHeight: 22 },
    stats: { flexDirection: 'row', padding: 16, gap: 16 },
    stat: { fontSize: 14, color: c.textPrimary, fontWeight: '600' }
  }));

  return (
    <ScrollView style={styles.container} testID="store-screen">
      <View style={styles.banner}>
        <Text style={styles.brand}>{branding.appName}</Text>
        <Text style={styles.title}>{storeName}</Text>
        {slug ? <Text style={styles.slug}>/store/{slug}</Text> : null}
      </View>
      {isVerified ? <Text style={styles.badge}>Verified Store</Text> : null}
      {description ? <Text style={styles.description}>{description}</Text> : null}
      <View style={styles.stats}>
        <Text style={styles.stat}>Trust: {trustScore}</Text>
        <Text style={styles.stat}>Rating: {rating.toFixed(1)}</Text>
      </View>
    </ScrollView>
  );
}
