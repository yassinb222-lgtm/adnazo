import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import branding from '../config/branding';

interface NearbyItem {
  id: number;
  title?: string;
  name?: string;
  distance_km?: number;
}

interface Props {
  items?: NearbyItem[];
  type?: 'ads' | 'stores';
}

export default function NearbyScreen({ items = [], type = 'ads' }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 8 },
    name: { fontSize: 16, fontWeight: '600' },
    dist: { fontSize: 13, color: colors.primary, marginTop: 4 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 }
  }));


  return (
    <View style={styles.container} testID="nearby-screen">
      <Text style={styles.brand}>{branding.appName}</Text>
      <Text style={styles.title}>Nearby {type === 'stores' ? 'Stores' : 'Listings'}</Text>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.row} testID={`nearby-${item.id}`}>
            <Text style={styles.name}>{item.title || item.name}</Text>
            {item.distance_km != null ? (
              <Text style={styles.dist}>{item.distance_km} km away</Text>
            ) : null}
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No nearby items</Text>}
      />
    </View>
  );
}
