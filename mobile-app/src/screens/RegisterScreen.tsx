import React, { useState } from 'react';
import { Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { registerUser, clearAuthError } from '../store/authSlice';
import { validateRegisterForm } from '../utils/validators';
import { AuthStackParamList } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Button, Skeleton } from '../components/ui';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export default function RegisterScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', padding: SPACING.xl, backgroundColor: palette.backgroundSecondary },
    title: { ...Typography.heading(palette.text, false), textAlign: 'center', marginBottom: SPACING.xl },
    input: {
      height: SPACING.xxxl + SPACING.xs,
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: RADIUS.sm,
      paddingHorizontal: SPACING.md,
      marginBottom: SPACING.sm,
      backgroundColor: palette.card,
      ...Typography.body(palette.text, false),
    },
    link: { ...Typography.bodySm(palette.primary, false), textAlign: 'center', marginTop: SPACING.md },
    error: { ...Typography.bodySm(palette.error, false), textAlign: 'center', marginBottom: SPACING.sm },
    skeletonWrap: { gap: SPACING.sm },
  });

  const handleRegister = async () => {
    const validationError = validateRegisterForm(fullName, email, password, confirmPassword);
    if (validationError) {
      Alert.alert('Validation', validationError);
      return;
    }
    dispatch(clearAuthError());
    const result = await dispatch(registerUser({ fullName, email, password }));
    if (registerUser.fulfilled.match(result)) {
      Alert.alert('Success', 'Account created. Please sign in.', [
        { text: 'OK', onPress: () => navigation.navigate('Login') },
      ]);
    }
  };

  if (isLoading) {
    return (
      <KeyboardAvoidingView style={[styles.container, styles.skeletonWrap]}>
        {[1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} height={SPACING.xxxl + SPACING.xs} radius={RADIUS.sm} />
        ))}
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="register-screen"
    >
      <Text style={styles.title}>Create Account</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TextInput style={styles.input} placeholder="Full name" placeholderTextColor={palette.textSecondary} value={fullName} onChangeText={setFullName} testID="name-input" />
      <TextInput style={styles.input} placeholder="Email" placeholderTextColor={palette.textSecondary} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" testID="email-input" />
      <TextInput style={styles.input} placeholder="Password" placeholderTextColor={palette.textSecondary} value={password} onChangeText={setPassword} secureTextEntry testID="password-input" />
      <TextInput style={styles.input} placeholder="Confirm password" placeholderTextColor={palette.textSecondary} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry testID="confirm-password-input" />

      <Button label="Register" variant="primary" onPress={handleRegister} fullWidth testID="register-button" rtl={false} />

      <TouchableOpacity onPress={() => navigation.navigate('Login')} testID="login-link">
        <Text style={styles.link}>Already have an account? Sign in</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}
