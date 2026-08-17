import { Platform, TextStyle } from 'react-native';
import { TYPE_SCALE } from './designSystem';

/**
 * Cairo — Arabic / RTL
 * Inter — English / Latin / UI chrome
 * Font files: assets/fonts/ (linked via react-native.config.js)
 */
export const FONTS = {
  arabic: Platform.select({ ios: 'Cairo', android: 'Cairo', default: 'Cairo' }) as string,
  latin: Platform.select({ ios: 'Inter', android: 'Inter', default: 'Inter' }) as string,
} as const;

/** Weight → PostScript name suffix for linked font files. */
export const FONT_WEIGHTS = {
  '400': 'Regular',
  '500': 'Medium',
  '600': 'SemiBold',
  '700': 'Bold',
  '800': 'ExtraBold',
  '900': 'ExtraBold',
} as const;

type ScaleKey = keyof typeof TYPE_SCALE;

export function fontFamilyForWeight(rtl: boolean, weight: TextStyle['fontWeight'] = '400'): string {
  const base = rtl ? FONTS.arabic : FONTS.latin;
  const suffix = FONT_WEIGHTS[String(weight) as keyof typeof FONT_WEIGHTS] ?? 'Regular';
  return `${base}-${suffix}`;
}

export function textStyle(
  scaleKey: ScaleKey,
  opts?: { rtl?: boolean; color?: string; weight?: TextStyle['fontWeight'] }
): TextStyle {
  const t = TYPE_SCALE[scaleKey];
  const weight = opts?.weight ?? t.weight;
  const rtl = opts?.rtl ?? true;
  return {
    fontFamily: fontFamilyForWeight(rtl, weight),
    fontSize: t.size,
    lineHeight: t.lineHeight,
    fontWeight: Platform.OS === 'ios' ? weight : undefined,
    color: opts?.color,
    writingDirection: rtl ? 'rtl' : 'ltr',
  };
}

export const Typography = {
  display: (color: string, rtl = true) => textStyle('display', { color, rtl }),
  heading: (color: string, rtl = true) => textStyle('heading', { color, rtl }),
  title: (color: string, rtl = true) => textStyle('title', { color, rtl }),
  titleLg: (color: string, rtl = true) => textStyle('titleLg', { color, rtl }),
  titleSm: (color: string, rtl = true) => textStyle('titleSm', { color, rtl }),
  body: (color: string, rtl = true) => textStyle('body', { color, rtl }),
  bodyLg: (color: string, rtl = true) => textStyle('bodyLg', { color, rtl }),
  bodySm: (color: string, rtl = true) => textStyle('bodySm', { color, rtl }),
  caption: (color: string, rtl = true) => textStyle('caption', { color, rtl }),
  label: (color: string) => textStyle('label', { color, rtl: false }),
};
