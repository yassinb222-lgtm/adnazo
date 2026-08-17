import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import branding from '../config/branding';

interface Campaign {
  id: number;
  name: string;
  status: string;
  budget_total: number;
  budget_spent: number;
  impressions: number;
  clicks: number;
}

interface Props {
  campaigns?: Campaign[];
  onCreateCampaign?: () => void;
}

export default function CampaignDashboardScreen({ campaigns = [], onCreateCampaign }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    button: { backgroundColor: colors.primary, borderRadius: 10, padding: 14, marginBottom: 16 },
    buttonText: { color: colors.white, textAlign: 'center', fontWeight: '600' },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 12, marginBottom: 8 },
    name: { fontSize: 16, fontWeight: '600' },
    status: { fontSize: 12, color: colors.primary, marginTop: 4, textTransform: 'capitalize' },
    stats: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
    empty: { textAlign: 'center', color: colors.textSecondary, marginTop: 40 }
  }));


  return (
    <View style={styles.container} testID="campaign-dashboard-screen">
      <Text style={styles.brand}>{branding.appName} Ads</Text>
      <Text style={styles.title}>Campaign Dashboard</Text>
      <TouchableOpacity style={styles.button} onPress={onCreateCampaign} testID="create-campaign-btn">
        <Text style={styles.buttonText}>Create Campaign</Text>
      </TouchableOpacity>
      <FlatList
        data={campaigns}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.row} testID={`campaign-${item.id}`}>
            <Text style={styles.name}>{item.name}</Text>
            <Text style={styles.status}>{item.status}</Text>
            <Text style={styles.stats}>
              ${item.budget_spent.toFixed(2)} / ${item.budget_total.toFixed(2)} — {item.impressions} imp, {item.clicks} clicks
            </Text>
          </View>
        )}
        ListEmptyComponent={<Text style={styles.empty}>No campaigns yet</Text>}
      />
    </View>
  );
}
