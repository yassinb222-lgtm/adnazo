import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useLocalization } from './LocalizationProvider';
import { updatePreferences } from '../api/preferences';
import branding from '../config/branding';

export default function LanguageSwitcherScreen() {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    content: { flex: 1 },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 12 },
    current: { fontSize: 14, color: colors.textSecondary, marginBottom: 16 },
    row: { backgroundColor: colors.card, borderRadius: 8, padding: 14, marginBottom: 8 },
    active: { borderWidth: 2, borderColor: colors.primary },
    rowText: { fontSize: 16, fontWeight: '600' }
  }));


  const { locale, rtl, t, switchLanguage, supportedLocales } = useLocalization();

  return (
    <ScrollView style={styles.container} testID="language-switcher-screen">
      <View style={styles.content}>
        <Text style={styles.brand}>{branding.appName}</Text>
        <Text style={styles.title}>{t('settings')}</Text>
        <Text style={styles.current}>{locale.toUpperCase()} {rtl ? '(RTL)' : '(LTR)'}</Text>
        {supportedLocales.map(code => (
          <TouchableOpacity
            key={code}
            style={[styles.row, locale === code && styles.active]}
            onPress={() => {
              switchLanguage(code);
              if (code === 'ar' || code === 'en' || code === 'fr') {
                updatePreferences({ language: code }).catch(() => {});
              }
            }}
            testID={`lang-${code}`}
          >
            <Text style={styles.rowText}>{code.toUpperCase()}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </ScrollView>
  );
}
