import React, { useState } from 'react';
import { View, TextInput, StyleSheet, Alert } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useNavigation } from '@react-navigation/native';
import { createTicket } from '../api/support';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Button } from '../components/ui';
import { MainStackParamList } from '../types';

export default function CreateTicketScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);

  const styles = StyleSheet.create({
    container: { flex: 1, padding: SPACING.lg, backgroundColor: palette.backgroundSecondary, gap: SPACING.sm },
    input: {
      borderWidth: 1, borderColor: palette.border, borderRadius: RADIUS.md,
      padding: SPACING.md, color: palette.text, backgroundColor: palette.card
    }
  });

  return (
    <View style={styles.container} testID="create-ticket-screen">
      <TextInput style={styles.input} placeholder="Subject" value={subject} onChangeText={setSubject} placeholderTextColor={palette.textSecondary} />
      <TextInput style={[styles.input, { minHeight: 120 }]} placeholder="Message" value={message} onChangeText={setMessage} multiline placeholderTextColor={palette.textSecondary} />
      <Button
        label="Submit"
        loading={saving}
        onPress={async () => {
          if (!subject.trim() || !message.trim()) return;
          setSaving(true);
          try {
            await createTicket(subject.trim(), message.trim());
            navigation.navigate('SupportTickets');
          } catch (err) {
            Alert.alert('Support', err instanceof Error ? err.message : 'Could not create ticket');
          } finally {
            setSaving(false);
          }
        }}
      />
    </View>
  );
}
