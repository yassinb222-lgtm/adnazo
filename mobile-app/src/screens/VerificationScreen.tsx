import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Alert } from 'react-native';
import { getVerificationStatus, requestVerification, VerificationStatus } from '../api/verification';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Button } from '../components/ui';
import branding from '../config/branding';

const VERIFICATION_TYPES = [
  { id: 'email', label: 'Email Verification' },
  { id: 'phone', label: 'Phone Verification' },
  { id: 'government_id', label: 'Government ID' },
  { id: 'business_registration', label: 'Business Registration' },
  { id: 'address_proof', label: 'Address Proof' }
];

export default function VerificationScreen() {
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [status, setStatus] = useState<VerificationStatus | null>(null);

  const load = useCallback(() => {
    getVerificationStatus().then(setStatus).catch(() => setStatus(null));
  }, []);
  useEffect(() => { load(); }, [load]);

  const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg, backgroundColor: palette.backgroundSecondary },
    title: { ...Typography.title(palette.text, false), marginVertical: SPACING.sm }
  });

  return (
    <ScrollView style={styles.container} testID="verification-screen">
      <Text style={Typography.bodySm(palette.primary, false)}>{branding.appName}</Text>
      <Text style={styles.title}>Verification</Text>
      <Text style={Typography.body(palette.textSecondary, false)}>Status: {status?.status || 'unknown'}</Text>
      {(status?.badges || []).map((b) => (
        <Text key={b.type} style={Typography.bodySm(palette.text, false)}>✓ {b.badge}</Text>
      ))}
      {VERIFICATION_TYPES.map((t) => (
        <Button
          key={t.id}
          label={t.label}
          testID={`verify-${t.id}`}
          onPress={async () => {
            try {
              await requestVerification(t.id);
              load();
            } catch (err) {
              Alert.alert('Verification', err instanceof Error ? err.message : 'Request failed');
            }
          }}
        />
      ))}
    </ScrollView>
  );
}
