import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, KeyboardAvoidingView, Platform, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAppDispatch, useAppSelector } from '../hooks/useStore';
import { loginUser, clearAuthError } from '../store/authSlice';
import { validateLoginForm } from '../utils/validators';
import { AuthStackParamList } from '../types';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { Button, Skeleton } from '../components/ui';
import branding from '../config/branding';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export default function LoginScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((s) => s.auth);
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', padding: SPACING.xl, backgroundColor: palette.backgroundSecondary },
    logo: { ...Typography.display(palette.primary, false), textAlign: 'center', marginBottom: SPACING.xs },
    subtitle: { ...Typography.body(palette.textSecondary, false), textAlign: 'center', marginBottom: SPACING.xxl },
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

  const handleLogin = async () => {
    const validationError = validateLoginForm(email, password);
    if (validationError) {
      Alert.alert('Validation', validationError);
      return;
    }
    dispatch(clearAuthError());
    await dispatch(loginUser({ email, password }));
  };

  if (isLoading) {
    return (
      <View style={[styles.container, styles.skeletonWrap]}>
        <Skeleton height={SPACING.xxxl} radius={RADIUS.md} />
        <Skeleton height={SPACING.xxxl + SPACING.xs} radius={RADIUS.sm} />
        <Skeleton height={SPACING.xxxl + SPACING.xs} radius={RADIUS.sm} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="login-screen"
    >
      <Text style={styles.logo}>{branding.appName}</Text>
      <Text style={styles.subtitle}>{branding.slogan}</Text>

      {error ? <Text style={styles.error} testID="login-error">{error}</Text> : null}

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor={palette.textSecondary}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        autoCapitalize="none"
        testID="email-input"
      />
      <TextInput
        style={styles.input}
        placeholder="Password"
        placeholderTextColor={palette.textSecondary}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        testID="password-input"
      />

      <Button label="Sign In" variant="primary" onPress={handleLogin} fullWidth testID="login-button" rtl={false} />

      <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} testID="forgot-password-link">
        <Text style={styles.link}>Forgot password?</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate('Register')} testID="register-link">
        <Text style={styles.link}>Create an account</Text>
      </TouchableOpacity>
    </KeyboardAvoidingView>
  );
}
