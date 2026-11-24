import type { FontFamilyDefinition } from 'expo-font';
import {
  LibreBaskerville_400Regular,
  LibreBaskerville_700Bold,
} from '@expo-google-fonts/libre-baskerville';

/**
 * Browsers have no Baskerville to rely on, so web loads the boards' Libre
 * Baskerville as one family. Its regular and bold faces let `fontWeight: '700'`
 * pick the real bold cut instead of a synthesized one.
 */
export const displayFontFamilies: FontFamilyDefinition[] = [
  {
    fontFamily: 'Libre Baskerville',
    fontDefinitions: [
      { path: LibreBaskerville_400Regular, weight: 400 },
      { path: LibreBaskerville_700Bold, weight: 700 },
    ],
  },
];
