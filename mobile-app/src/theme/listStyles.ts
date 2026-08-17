import { StyleSheet } from 'react-native';
import { RADIUS, SPACING } from './designSystem';
import { Typography } from './typography';
import type { PaletteColors } from './designSystem';

/** Shared list/form screen styles — Phase 9.1 UX unification. */
export function listScreenStyles(palette: PaletteColors) {
  return StyleSheet.create({
    container: {
      flex: 1,
      padding: SPACING.md,
      backgroundColor: palette.backgroundSecondary,
    },
    input: {
      borderWidth: 1,
      borderColor: palette.border,
      borderRadius: RADIUS.md,
      padding: SPACING.sm,
      color: palette.text,
      backgroundColor: palette.card,
      marginBottom: SPACING.sm,
      ...Typography.body(palette.text, false),
    },
    row: {
      backgroundColor: palette.card,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      marginBottom: SPACING.sm,
    },
    rowBetween: {
      backgroundColor: palette.card,
      borderRadius: RADIUS.lg,
      padding: SPACING.md,
      marginBottom: SPACING.sm,
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
    },
    actions: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: SPACING.sm,
      marginTop: SPACING.xs,
    },
  });
}
