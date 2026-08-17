import { useMemo } from 'react';
import { ThemeColors } from './colors';
import { useThemeContext } from './ThemeProvider';

export function useThemeColors(): ThemeColors {
  const { colors } = useThemeContext();
  return colors;
}

export function useThemeMode() {
  const { isDark, toggleTheme, setDarkMode } = useThemeContext();
  return { isDark, toggleTheme, setDarkMode };
}

export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const colors = useThemeColors();
  return useMemo(() => factory(colors), [colors]);
}

export default useThemeColors;
