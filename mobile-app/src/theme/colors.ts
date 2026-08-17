/**
 * Legacy color aliases — all values sourced from designSystem.ts.
 * Prefer getPalette() / useThemeColors() in new code.
 */
import { PALETTE, toLegacyThemeColors, type LegacyThemeColors } from './designSystem';

export const COLORS = toLegacyThemeColors(false);
export const DARK_COLORS = toLegacyThemeColors(true);

export type ThemeColors = LegacyThemeColors;

export { PALETTE, getPalette, CATEGORY_COLORS } from './designSystem';

export default COLORS;
