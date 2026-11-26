import type { FontFamilyDefinition } from 'expo-font';

/**
 * iOS draws display text in its built-in Baskerville, so native loads no
 * display font and needs no new binary.
 */
export const displayFontFamilies: FontFamilyDefinition[] = [];
