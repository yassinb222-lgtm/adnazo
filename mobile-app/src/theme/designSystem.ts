import { Dimensions, TextStyle, ViewStyle } from 'react-native';

/** Global design tokens — single source of truth for Adnazo mobile. */
export const BASE_WIDTH = 390;

const screenWidth = Dimensions.get('window').width;

export function scale(value: number): number {
  return (screenWidth / BASE_WIDTH) * value;
}

// ─── Spacing ───────────────────────────────────────────────────────────────

export const SPACING = {
  xxs: scale(4),
  xs: scale(8),
  sm: scale(12),
  md: scale(16),
  lg: scale(20),
  xl: scale(24),
  xxl: scale(32),
  xxxl: scale(40),
} as const;

// ─── Radius ────────────────────────────────────────────────────────────────

export const RADIUS = {
  sm: scale(8),
  md: scale(12),
  lg: scale(16),
  xl: scale(18),
  xxl: scale(24),
  pill: scale(28),
  full: 9999,
} as const;

// ─── Elevation & shadows ───────────────────────────────────────────────────

export const ELEVATION = {
  none: 0,
  sm: 2,
  md: 6,
  lg: 10,
  xl: 12,
} as const;

export const SHADOW = {
  light: {
    blur: scale(24),
    opacity: 0.08,
    offsetY: scale(8),
    elevation: ELEVATION.md,
    color: '#0F172A',
  },
  dark: {
    blur: scale(32),
    opacity: 0.18,
    offsetY: scale(10),
    elevation: ELEVATION.lg,
    color: '#6C4DFF',
    glow: true,
  },
  featured: {
    blur: scale(16),
    opacity: 0.5,
    offsetY: scale(8),
    elevation: ELEVATION.xl,
    color: '#6C4DFF',
  },
} as const;

// ─── Z-index ───────────────────────────────────────────────────────────────

export const Z_INDEX = {
  base: 0,
  raised: 10,
  dropdown: 100,
  sticky: 200,
  overlay: 300,
  modal: 400,
  toast: 500,
} as const;

// ─── Animation ─────────────────────────────────────────────────────────────

export const ANIMATION = {
  fast: 200,
  normal: 250,
  slow: 360,
  pressCategory: 250,
  pressCard: 260,
  tabChange: 250,
  favBounce: 120,
  centerPress: 200,
  themeSwitch: 360,
} as const;

// ─── Raw brand colors (never use directly in components) ───────────────────

const BRAND = {
  primary: '#6C4DFF',
  primaryHover: '#5A3FE6',
  primaryLight: '#F0EBFF',
  primaryGradientStart: '#6C4DFF',
  primaryGradientEnd: '#8B6CFF',
  primaryGradientBase: '#5A3FE6',
  accent: '#00D4AA',
  white: '#FFFFFF',
  shadowBase: '#0F172A',
} as const;

export const CATEGORY_COLORS = {
  electronics: '#7C4DFF',
  cars: '#2979FF',
  realEstate: '#00C853',
  fashion: '#FF9100',
  services: '#00B8D4',
  other: '#FF4081',
} as const;

export const AMBIENT_COLORS = {
  purple: BRAND.primary,
  blue: '#3B82F6',
  purpleSoft: BRAND.primaryGradientEnd,
} as const;

// ─── Semantic palettes (light / dark) ──────────────────────────────────────

export const PALETTE = {
  light: {
    background: BRAND.white,
    backgroundSecondary: '#F8F9FC',
    surface: BRAND.white,
    card: BRAND.white,
    primary: BRAND.primary,
    primaryHover: BRAND.primaryHover,
    primaryLight: BRAND.primaryLight,
    primaryGradientStart: BRAND.primaryGradientStart,
    primaryGradientEnd: BRAND.primaryGradientEnd,
    primaryGradientBase: BRAND.primaryGradientBase,
    accent: BRAND.accent,
    text: '#111827',
    textSecondary: '#6B7280',
    inactive: '#9CA3AF',
    border: '#E8ECF4',
    success: '#00C853',
    warning: '#FF9100',
    error: '#FF4081',
    info: '#2979FF',
    premium: BRAND.primary,
    glass: 'rgba(255,255,255,0.92)',
    glassBorder: 'rgba(232,236,244,0.95)',
    overlay: 'rgba(5,8,22,0.72)',
    badgeBg: 'rgba(255,255,255,0.95)',
    skeleton: '#E8ECF4',
    skeletonDark: '#1E2A4A',
    chatReceived: BRAND.white,
    chatSent: BRAND.primaryLight,
    white: BRAND.white,
    onPrimary: BRAND.white,
    category: CATEGORY_COLORS,
    ambient: AMBIENT_COLORS,
  },
  dark: {
    background: '#050816',
    backgroundSecondary: '#0B1225',
    surface: '#0B1225',
    card: '#111A33',
    primary: BRAND.primary,
    primaryHover: BRAND.primaryGradientEnd,
    primaryLight: '#1E1638',
    primaryGradientStart: BRAND.primaryGradientStart,
    primaryGradientEnd: BRAND.primaryGradientEnd,
    primaryGradientBase: BRAND.primaryGradientBase,
    accent: '#34D399',
    text: BRAND.white,
    textSecondary: '#B6BED4',
    inactive: '#B6BED4',
    border: 'rgba(108,77,255,0.18)',
    success: '#4ADE80',
    warning: '#FB923C',
    error: '#F87171',
    info: '#60A5FA',
    premium: BRAND.primary,
    glass: 'rgba(17,26,51,0.92)',
    glassBorder: 'rgba(108,77,255,0.2)',
    overlay: 'rgba(5,8,22,0.72)',
    badgeBg: 'rgba(17,26,51,0.9)',
    skeleton: '#1E2A4A',
    skeletonDark: '#1E2A4A',
    chatReceived: '#111A33',
    chatSent: '#1E1638',
    white: BRAND.white,
    onPrimary: BRAND.white,
    category: CATEGORY_COLORS,
    ambient: AMBIENT_COLORS,
  },
} as const;

export type PaletteColors = typeof PALETTE.light | typeof PALETTE.dark;
export type CategoryColorKey = keyof typeof CATEGORY_COLORS;

// ─── Typography scale ──────────────────────────────────────────────────────

export const TYPE_SCALE = {
  caption: { size: scale(11), lineHeight: scale(14), weight: '500' as TextStyle['fontWeight'] },
  label: { size: scale(10), lineHeight: scale(12), weight: '500' as TextStyle['fontWeight'] },
  bodySm: { size: scale(13), lineHeight: scale(18), weight: '500' as TextStyle['fontWeight'] },
  body: { size: scale(15), lineHeight: scale(22), weight: '500' as TextStyle['fontWeight'] },
  bodyLg: { size: scale(17), lineHeight: scale(24), weight: '600' as TextStyle['fontWeight'] },
  titleSm: { size: scale(20), lineHeight: scale(28), weight: '700' as TextStyle['fontWeight'] },
  title: { size: scale(22), lineHeight: scale(30), weight: '700' as TextStyle['fontWeight'] },
  titleLg: { size: scale(26), lineHeight: scale(34), weight: '800' as TextStyle['fontWeight'] },
  heading: { size: scale(24), lineHeight: scale(32), weight: '700' as TextStyle['fontWeight'] },
  display: { size: scale(28), lineHeight: scale(32), weight: '700' as TextStyle['fontWeight'] },
} as const;

// ─── Helpers ───────────────────────────────────────────────────────────────

export function getPalette(isDark: boolean): PaletteColors {
  return isDark ? PALETTE.dark : PALETTE.light;
}

export function shadowStyle(isDark: boolean, offsetY?: number, variant: 'default' | 'featured' = 'default'): ViewStyle {
  const s = variant === 'featured' ? SHADOW.featured : isDark ? SHADOW.dark : SHADOW.light;
  const palette = getPalette(isDark);
  return {
    shadowColor: variant === 'featured' ? s.color : isDark ? palette.primary : s.color,
    shadowOffset: { width: 0, height: offsetY ?? s.offsetY },
    shadowOpacity: s.opacity,
    shadowRadius: s.blur,
    elevation: s.elevation,
  };
}

/** Home screen theme accessor — palette + shadow tokens only. */
export function getHomeTheme(isDark: boolean) {
  return {
    colors: getPalette(isDark),
    shadow: isDark ? SHADOW.dark : SHADOW.light,
    category: CATEGORY_COLORS,
  };
}

/** Map semantic palette to legacy ThemeColors shape used by useThemeColors(). */
export function toLegacyThemeColors(isDark: boolean) {
  const p = getPalette(isDark);
  return {
    primary: p.primary,
    primaryHover: p.primaryHover,
    primaryLight: p.primaryLight,
    primaryGradientStart: p.primaryGradientStart,
    primaryGradientEnd: p.primaryGradientEnd,
    accent: p.accent,
    background: p.background,
    backgroundSecondary: p.backgroundSecondary,
    surface: p.surface,
    card: p.card,
    border: p.border,
    textPrimary: p.text,
    textSecondary: p.textSecondary,
    success: p.success,
    warning: p.warning,
    error: p.error,
    white: p.white,
    grayInactive: p.inactive,
    glass: p.glass,
    shadow: isDark ? SHADOW.dark.color : SHADOW.light.color,
    chatReceived: p.chatReceived,
    chatSent: p.chatSent,
    category: p.category,
  };
}

export type LegacyThemeColors = ReturnType<typeof toLegacyThemeColors>;
