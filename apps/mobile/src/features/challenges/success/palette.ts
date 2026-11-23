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

/**
 * The Success stat cards from the motion board. Each card is drawn in its own
 * color with a label on top and a body below. In navy the value takes the
 * card color, and in cream it is ink.
 */
export type StatArt = {
  streak: string;
  week: string;
  label: string;
  body: string;
  value: string | null;
};

export const statArt: Record<Appearance, StatArt> = {
  light: {
    streak: '#F2BF9D',
    week: '#92CDAF',
    label: colors.ink,
    body: colors.white,
    value: colors.ink,
  },
  dark: {
    streak: colors.peach,
    week: '#92CDAF',
    label: colors.ink,
    body: colors.navyBorder,
    value: null,
  },
};

/**
 * The streak flame's gradient stops from the motion board, top to bottom,
 * then its light core. Sparks are the burst's colors: the first for the
 * light streaks, the rest for the small shapes. Embers drift off the flame.
 */
export type FlameArt = {
  top: string;
  mid: string;
  bottom: string;
  core: string;
  sparks: readonly [string, string, string, string];
  ember: string;
};

export const flameArt: Record<Appearance, FlameArt> = {
  light: {
    top: '#D9714F',
    mid: '#E98C6A',
    bottom: '#F2A882',
    core: colors.peach,
    sparks: ['#F2A882', '#E98C6A', '#D9714F', '#C8603F'],
    ember: '#D9714F',
  },
  dark: {
    top: '#E98C6A',
    mid: '#F2A882',
    bottom: '#F5C7AE',
    core: colors.peach,
    sparks: [colors.peach, '#F2A882', '#E98C6A', '#F5C7AE'],
    ember: '#E98C6A',
  },
};

/**
 * The streak screen's week rings where the board differs from the theme
 * roles: the quiet ring of a day without a challenge, the glow around today
 * and the names of those days.
 */
export type WeekArt = { ring: string; todayGlow: string; quietName: string };

export const weekArt: Record<Appearance, WeekArt> = {
  light: {
    ring: '#E0D2C5',
    todayGlow: 'rgba(233, 140, 106, 0.45)',
    quietName: '#6A7B8C',
  },
  dark: {
    ring: 'rgba(249, 239, 232, 0.18)',
    todayGlow: 'rgba(252, 225, 203, 0.42)',
    quietName: 'rgba(249, 239, 232, 0.58)',
  },
};
