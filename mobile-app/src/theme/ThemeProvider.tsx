import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing } from 'react-native';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ANIMATION, toLegacyThemeColors, type LegacyThemeColors } from './designSystem';
import { getPreferences, updatePreferences } from '../api/preferences';

const STORAGE_KEY = '@adnazo/theme_mode';

type ThemeMode = 'light' | 'dark';

type ThemeContextValue = {
  isDark: boolean;
  colors: LegacyThemeColors;
  toggleTheme: () => void;
  setDarkMode: (value: boolean) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<ThemeMode>('light');
  const [ready, setReady] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;
  const half = ANIMATION.themeSwitch / 2;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const prefs = await getPreferences();
        if (cancelled) return;
        if (prefs.theme === 'dark') setMode('dark');
        else if (prefs.theme === 'system') {
          setMode(Appearance.getColorScheme() === 'dark' ? 'dark' : 'light');
        } else if (prefs.theme === 'light') setMode('light');
      } catch {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (!cancelled && (stored === 'dark' || stored === 'light')) setMode(stored);
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const persist = useCallback(
    (next: ThemeMode) => {
      Animated.sequence([
        Animated.timing(fade, {
          toValue: 0.88,
          duration: half,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(fade, {
          toValue: 1,
          duration: half,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start();
      setMode(next);
      AsyncStorage.setItem(STORAGE_KEY, next).catch(() => {});
      updatePreferences({ theme: next }).catch(() => {});
    },
    [fade, half]
  );

  const toggleTheme = useCallback(() => {
    persist(mode === 'dark' ? 'light' : 'dark');
  }, [mode, persist]);

  const setDarkMode = useCallback(
    (value: boolean) => {
      persist(value ? 'dark' : 'light');
    },
    [persist]
  );

  const value = useMemo<ThemeContextValue>(
    () => ({
      isDark: mode === 'dark',
      colors: toLegacyThemeColors(mode === 'dark'),
      toggleTheme,
      setDarkMode,
    }),
    [mode, toggleTheme, setDarkMode]
  );

  const providerValue = ready
    ? value
    : {
        isDark: false,
        colors: toLegacyThemeColors(false),
        toggleTheme,
        setDarkMode,
      };

  return (
    <ThemeContext.Provider value={providerValue}>
      <Animated.View style={{ flex: 1, opacity: fade }}>{children}</Animated.View>
    </ThemeContext.Provider>
  );
}

export function useThemeContext(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useThemeContext must be used within ThemeProvider');
  return ctx;
}
