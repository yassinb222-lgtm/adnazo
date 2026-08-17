import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import branding from '../config/branding';

interface Props {
  salesTrend?: string;
  revenueForecast?: number;
  demandScore?: number;
  alerts?: string[];
  promotionTip?: string;
}

export default function SellerInsightsScreen({
  salesTrend = 'stable',
  revenueForecast = 0,
  demandScore = 50,
  alerts = [],
  promotionTip = 'Consider a featured listing to boost visibility'
}: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    hero: { backgroundColor: colors.primary, borderRadius: 12, padding: 20, marginBottom: 16 },
    heroLabel: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
    heroValue: { color: colors.white, fontSize: 32, fontWeight: '700', marginTop: 4 },
    grid: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    metric: { flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 16, alignItems: 'center' },
    metricValue: { fontSize: 20, fontWeight: '700', textTransform: 'capitalize' },
    metricLabel: { fontSize: 12, color: colors.textSecondary, marginTop: 4 },
    section: { fontSize: 16, fontWeight: '600', marginTop: 12, marginBottom: 8 },
    alert: { fontSize: 14, color: colors.textSecondary, marginBottom: 4 },
    tip: { fontSize: 14, color: colors.primary, backgroundColor: colors.card, padding: 12, borderRadius: 8 }
  }));


  return (
    <ScrollView style={styles.container} testID="seller-insights-screen">
      <Text style={styles.brand}>{branding.appName} AI Insights</Text>
      <Text style={styles.title}>Seller Insights</Text>
      <View style={styles.hero}>
        <Text style={styles.heroLabel}>Revenue Forecast</Text>
        <Text style={styles.heroValue}>${revenueForecast.toFixed(2)}</Text>
      </View>
      <View style={styles.grid}>
        <Metric label="Sales Trend" value={salesTrend} styles={styles} />
        <Metric label="Demand Score" value={String(demandScore)} suffix="" styles={styles} />
      </View>
      <Text style={styles.section}>Inventory Alerts</Text>
      {(alerts.length ? alerts : ['No alerts']).map((a, i) => (
        <Text key={i} style={styles.alert}>{a}</Text>
      ))}
      <Text style={styles.section}>AI Promotion Tip</Text>
      <Text style={styles.tip}>{promotionTip}</Text>
    </ScrollView>
  );
}

function Metric({
  label,
  value,
  suffix = '',
  styles
}: {
  label: string;
  value: string;
  suffix?: string;
  styles: ReturnType<typeof StyleSheet.create>;
}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}{suffix}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}
