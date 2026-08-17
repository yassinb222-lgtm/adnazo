import React from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, TextInput, TouchableOpacity, Text, StyleSheet } from 'react-native';

interface Props {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit: () => void;
  placeholder?: string;
}

export default function SearchBar({
  value,
  onChangeText,
  onSubmit,
  placeholder = 'Search ads...'
}: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flexDirection: 'row', padding: 12, gap: 8 },
    input: {
      flex: 1,
      height: 44,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 12,
      fontSize: 15,
      backgroundColor: colors.card
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: 8,
      paddingHorizontal: 16,
      justifyContent: 'center'
    },
    buttonText: { color: colors.white, fontWeight: '600', fontSize: 14 }
  }));


  return (
    <View style={styles.container} testID="search-bar">
      <TextInput
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="colors.textSecondary"
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        testID="search-input"
      />
      <TouchableOpacity style={styles.button} onPress={onSubmit} testID="search-button">
        <Text style={styles.buttonText}>Search</Text>
      </TouchableOpacity>
    </View>
  );
}
