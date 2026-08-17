import React, { useCallback, useState } from 'react';
import { View, Text, TextInput, Switch, Alert } from 'react-native';
import { createAlert, deleteAlert, listAlerts, setAlertEnabled, AlertRule } from '../api/alerts';
import { listSavedSearches, SavedSearch } from '../api/saved-searches';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import ScreenState from '../components/ScreenState';
import { Button } from '../components/ui';
import { listScreenStyles } from '../theme/listStyles';
import { useAsyncLoad } from '../hooks/useAsyncLoad';

export default function AlertsScreen() {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const styles = listScreenStyles(palette);
  const [name, setName] = useState('');
  const [searchId, setSearchId] = useState('');

  const loader = useCallback(async () => {
    const [alerts, searches] = await Promise.all([listAlerts(), listSavedSearches()]);
    return { alerts, searches };
  }, []);
  const { data, loading, error, reload } = useAsyncLoad(loader, {
    alerts: [] as AlertRule[],
    searches: [] as SavedSearch[],
  });

  return (
    <View style={styles.container} testID="alerts-screen">
      <TextInput style={styles.input} placeholder="Alert name" value={name} onChangeText={setName} placeholderTextColor={palette.textSecondary} />
      <TextInput style={styles.input} placeholder="Saved search ID" value={searchId} onChangeText={setSearchId} keyboardType="number-pad" placeholderTextColor={palette.textSecondary} />
      {data.searches.length ? (
        <Text style={Typography.caption(palette.textSecondary, false)}>
          Saved searches: {data.searches.map((s) => `${s.id}:${s.name || s.query}`).join(', ')}
        </Text>
      ) : null}
      <Button
        label="Create alert"
        rtl={false}
        onPress={async () => {
          const id = parseInt(searchId, 10);
          if (!name.trim() || !id) return;
          try {
            await createAlert(id, name.trim());
            setName(''); setSearchId('');
            reload();
          } catch (err) {
            Alert.alert('Alerts', err instanceof Error ? err.message : 'Could not create');
          }
        }}
      />
      <ScreenState
        loading={loading}
        error={error}
        empty={!loading && data.alerts.length === 0}
        emptyTitle="No alerts"
        emptyDescription="Create an alert from a saved search to get notified."
        onRetry={reload}
      >
        {data.alerts.map((item) => (
          <View key={item.id} style={styles.row}>
            <Text style={Typography.body(palette.text, false)}>{item.name}</Text>
            <View style={styles.actions}>
              <Switch value={Boolean(item.enabled)} onValueChange={async (v) => { await setAlertEnabled(item.id, v); reload(); }} />
              <Button label="Delete" variant="danger" rtl={false} onPress={async () => { await deleteAlert(item.id); reload(); }} />
            </View>
          </View>
        ))}
      </ScreenState>
    </View>
  );
}
