import React, { useState } from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { requestPasswordReset } from '../api/auth';
import { validateForgotPasswordForm } from '../utils/validators';
import { AuthStackParamList } from '../types';
import LoadingSpinner from '../components/LoadingSpinner';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export default function ForgotPasswordScreen({ navigation }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.backgroundSecondary },
    title: { fontSize: 24, fontWeight: '700', color: colors.textPrimary, textAlign: 'center', marginBottom: 8 },
    subtitle: { fontSize: 14, color: colors.textSecondary, textAlign: 'center', marginBottom: 24 },
    input: {
      height: 48,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 8,
      paddingHorizontal: 16,
      marginBottom: 12,
      backgroundColor: colors.card,
      fontSize: 15
    },
    button: {
      backgroundColor: colors.primary,
      height: 48,
      borderRadius: 8,
      justifyContent: 'center',
      alignItems: 'center',
      marginTop: 8
    },
    buttonText: { color: colors.white, fontSize: 16, fontWeight: '600' },
    link: { color: colors.primary, textAlign: 'center', marginTop: 16, fontSize: 14 },
    success: { color: colors.success, textAlign: 'center', marginBottom: 16 }
  }));


  const [email, setEmail] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async () => {
    const validationError = validateForgotPasswordForm(email);
    if (validationError) {
      Alert.alert('Validation', validationError);
      return;
    }
    setIsLoading(true);
    try {
      const result = await requestPasswordReset(email);
      setSent(true);
      Alert.alert('Password Reset', result.message);
    } catch {
      Alert.alert('Error', 'Unable to process request. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) return <LoadingSpinner message="Sending reset link..." />;

  return (
    <View style={styles.container} testID="forgot-password-screen">
      <Text style={styles.title}>Reset Password</Text>
      <Text style={styles.subtitle}>
        Enter your email and we will send you instructions to reset your password.
      </Text>

      {sent ? (
        <Text style={styles.success} testID="reset-sent-message">
          Check your email for reset instructions.
        </Text>
      ) : null}

      <TextInput
        style={styles.input}
        placeholder="Email"
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        testID="email-input"
      />

      <TouchableOpacity style={styles.button} onPress={handleSubmit} testID="submit-button">
        <Text style={styles.buttonText}>Send Reset Link</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('Login')} testID="back-link">
        <Text style={styles.link}>Back to Sign In</Text>
      </TouchableOpacity>
    </View>
  );
}
