import type { Appearance } from '../../../theme/palettes';
import { colors } from '../../../theme/tokens';

/**
 * Illustration colors from the motion board. The screen's ground, text and
 * button come from the theme roles. These belong to the badge and confetti
 * alone, like the faces in `FeelingFace`.
 */
export type SuccessArt = {
  ray: string;
  rayOpacity: number;
  glowOpacity: number;
  badgeTop: string;
  badgeBottom: string;
  badgeRim: string;
  check: string;
  confetti: readonly [string, string, string, string, string, string];
};

const badge = {
  badgeTop: colors.peach,
  badgeBottom: '#F2BF9D',
  badgeRim: 'rgba(255, 252, 248, 0.7)',
  check: colors.ink,
} as const;

export const successArt: Record<Appearance, SuccessArt> = {
  light: {
    ...badge,
    ray: '#E9A87F',
    rayOpacity: 0.5,
    glowOpacity: 0.28,
    confetti: [
      colors.navy,
      '#E9A87F',
      '#1F4468',
      '#6FB892',
      '#F2BF9D',
      colors.feelingMuchLess,
    ],
  },
  dark: {
    ...badge,
    ray: colors.peach,
    rayOpacity: 0.33,
    glowOpacity: 0.2,
    confetti: [
      colors.peach,
      colors.feelingMore,
      '#92CDAF',
      colors.feelingMuchLess,
      colors.feelingLess,
      colors.cream,
    ],
  },
};

/** The streak flame's gradient stops from the motion board, top to bottom, then its light core. */
export type FlameArt = {
  top: string;
  mid: string;
  bottom: string;
  core: string;
};

export const flameArt: Record<Appearance, FlameArt> = {
  light: { top: '#D9714F', mid: '#E98C6A', bottom: '#F2A882', core: '#FCE1CB' },
  dark: { top: '#E98C6A', mid: '#F2A882', bottom: '#F5C7AE', core: '#FCE1CB' },
};
