import { colors } from './tokens';

export type Appearance = 'light' | 'dark';

/** A phone with no saved choice, or an unreadable one, shows navy. */
export const defaultAppearance: Appearance = 'dark';

/**
 * Colors by role, so a screen never names a palette value. "Ground" is the
 * screen background and the text drawn on it. "Card" is a raised surface and
 * its text. In navy the cards stay cream, so card text differs from ground text.
 */
export type ThemeColors = {
  background: string;
  /** Top, middle and bottom stops of the screen background. */
  backgroundGradient: readonly [string, string, string];
  /** The soft radial glow at the top of the screen. */
  backgroundGlow: string;
  text: string;
  mutedText: string;
  sectionLabel: string;
  errorText: string;
  /** A hairline drawn straight on the ground, such as a divider or timeline. */
  groundBorder: string;
  /** A box raised slightly off the ground without becoming a card. */
  groundRaised: string;

  card: string;
  cardBorder: string;
  /** Box shadows for the front deck card, the cards behind it and the active card. */
  cardShadow: string;
  cardBackShadow: string;
  activeCardShadow: string;
  cardText: string;
  cardMutedText: string;
  /** The venue name on a deck card. */
  cardLabel: string;
  /** The venue name on the active challenge card. */
  activeCardLabel: string;
  divider: string;
  iconChip: string;
  danger: string;
  dangerSoft: string;

  primary: string;
  primaryLip: string;
  onPrimary: string;
  outline: string;
  toggleOn: string;
  toggleOff: string;
  toggleKnob: string;
  segmentTrack: string;
  segmentInactive: string;

  tabBar: string;
  tabBarBorder: string;
  tabActive: string;
  tabInactive: string;
  chip: string;
  /** Quieter text on the ground that still reads at body size. */
  supportingText: string;
  /** A quiet pill beside the primary one, such as Skip, Give up or an unselected tab. */
  secondary: string;
  secondaryBorder: string;
  /** A day ring with nothing in it, such as a past day with no challenge. */
  emptyRing: string;
  /** The glow around today in the deck's week row. */
  todayGlow: string;
  /** The soft light behind the deck's cards, drawn only in navy (board A5). */
  deckGlow: string;

  /** The active challenge's countdown ring: arc, track, glow and caption. */
  timerRing: string;
  timerRingTrack: string;
  timerRingGlow: string;
  timerRingLabel: string;
  /** The light disc inside the ring, drawn only in cream. */
  timerRingDisc: string;

  /** A see-through surface on the ground, such as the Progress month summary. */
  panel: string;
  panelBorder: string;
  /** The ring around an active day. */
  ring: string;
  /** The glow around today and behind the current streak. */
  glow: string;
  /** Days that have not happened yet. */
  faintText: string;
  /** A text box drawn on the ground, such as the reflection writing box. */
  field: string;
  fieldBorder: string;
  /** The glow around a chosen choice, such as the reflection face ring. */
  selectionGlow: string;

  /** A bottom sheet over the scrim, such as iCloud Sync. Its text is `text`. */
  sheet: string;
  /** The confirmation dialog card, whiter than `card` in navy. */
  dialog: string;
  scrim: string;
};

export type Theme = {
  appearance: Appearance;
  colors: ThemeColors;
  /** `expo-status-bar` style: dark glyphs on cream, light glyphs on navy. */
  statusBar: 'dark' | 'light';
  /** `TextInput` `keyboardAppearance` that matches the ground. */
  keyboard: 'light' | 'dark';
};

// Cream follows the cream boards (A6, AC1 cream, S1C) for the roles matched
// to them so far, and keeps the earlier cream values for the rest.
const cream: ThemeColors = {
  background: colors.cream,
  backgroundGradient: [colors.cream, colors.cream, colors.successCanvas],
  backgroundGlow: colors.peach,
  text: colors.ink,
  mutedText: '#6A7B8C',
  sectionLabel: '#C8603F',
  errorText: '#8B1E32',
  groundBorder: '#E6D2C1',
  groundRaised: '#FFFCF8',

  card: '#FFFCF8',
  cardBorder: '#E6D2C1',
  cardShadow: '0px 16px 34px rgba(110, 70, 40, 0.16)',
  cardBackShadow: '-3px 5px 12px rgba(110, 70, 40, 0.12)',
  activeCardShadow: '0px 14px 30px rgba(110, 70, 40, 0.12)',
  cardText: colors.ink,
  cardMutedText: '#6B809B',
  cardLabel: '#6A7B8C',
  activeCardLabel: '#40546A',
  divider: colors.border,
  iconChip: colors.peach,
  danger: '#B3261E',
  dangerSoft: '#F6DAD3',

  // Every cream board fills its primary pill navy with cream text.
  primary: colors.navy,
  primaryLip: colors.navyBorder,
  onPrimary: colors.cream,
  outline: colors.border,
  toggleOn: colors.ink,
  toggleOff: colors.border,
  toggleKnob: colors.white,
  segmentTrack: '#F1E2D6',
  segmentInactive: '#5A6B7C',

  tabBar: colors.navy,
  tabBarBorder: colors.navyBorder,
  tabActive: colors.white,
  tabInactive: colors.border,
  chip: colors.peach,
  supportingText: '#4A5E72',
  secondary: '#FFFCF8',
  secondaryBorder: '#E0D2C5',
  emptyRing: '#E0D2C5',
  todayGlow: 'rgba(233, 140, 106, 0.45)',
  deckGlow: 'rgba(252, 225, 203, 0)',

  timerRing: colors.navy,
  timerRingTrack: '#EAD9C9',
  timerRingGlow: 'rgba(241, 164, 113, 0.5)',
  timerRingLabel: '#4A5E72',
  timerRingDisc: 'rgba(255, 252, 248, 0.95)',

  panel: '#FFFCF8',
  panelBorder: '#E6D2C1',
  ring: 'rgba(20, 47, 70, 0.34)',
  glow: 'rgba(241, 164, 113, 0.6)',
  faintText: '#98A3AE',
  field: '#FFFCF8',
  fieldBorder: '#E6D2C1',
  selectionGlow: 'transparent',

  sheet: colors.peach,
  dialog: colors.white,
  scrim: 'rgba(0, 0, 0, 0.4)',
};

// Navy comes from the navy boards (A5, AC1, R1, P1, D2, S1, U1, V1). Cards
// stay cream on the navy ground.
const navy: ThemeColors = {
  background: colors.navy,
  backgroundGradient: ['#1A3B5B', colors.navy, '#0B2133'],
  backgroundGlow: 'rgba(252, 225, 203, 0.30)',
  text: colors.cream,
  mutedText: 'rgba(249, 239, 232, 0.58)',
  sectionLabel: colors.peach,
  errorText: '#F59A8A',
  groundBorder: 'rgba(249, 239, 232, 0.12)',
  groundRaised: 'rgba(249, 239, 232, 0.07)',

  card: colors.cream,
  cardBorder: '#DDBFA6',
  cardShadow: '0px 18px 40px rgba(5, 18, 30, 0.35)',
  cardBackShadow: '-4px 6px 14px rgba(5, 18, 30, 0.28)',
  activeCardShadow: '0px 18px 40px rgba(5, 18, 30, 0.35)',
  cardText: colors.ink,
  cardMutedText: '#4A5E72',
  cardLabel: '#40546A',
  activeCardLabel: '#40546A',
  divider: '#E0D2C5',
  iconChip: colors.peach,
  danger: '#B3261E',
  dangerSoft: '#F6DAD3',

  primary: colors.peach,
  primaryLip: '#DDAF8A',
  onPrimary: colors.ink,
  outline: 'rgba(249, 239, 232, 0.24)',
  toggleOn: colors.navy,
  toggleOff: '#E0D2C5',
  toggleKnob: '#FFFCF8',
  segmentTrack: '#F1E2D6',
  segmentInactive: '#5A6B7C',

  tabBar: '#0B2133',
  tabBarBorder: '#0B2133',
  tabActive: colors.cream,
  tabInactive: 'rgba(249, 239, 232, 0.5)',
  chip: 'rgba(252, 225, 203, 0.14)',
  supportingText: 'rgba(249, 239, 232, 0.72)',
  secondary: 'transparent',
  secondaryBorder: 'rgba(249, 239, 232, 0.24)',
  emptyRing: 'rgba(249, 239, 232, 0.18)',
  todayGlow: 'rgba(252, 225, 203, 0.42)',
  deckGlow: 'rgba(252, 225, 203, 0.16)',

  timerRing: colors.peach,
  timerRingTrack: 'rgba(249, 239, 232, 0.12)',
  timerRingGlow: 'rgba(252, 225, 203, 0.45)',
  timerRingLabel: colors.peach,
  timerRingDisc: 'transparent',

  panel: 'rgba(249, 239, 232, 0.06)',
  panelBorder: 'rgba(249, 239, 232, 0.14)',
  ring: 'rgba(252, 225, 203, 0.42)',
  glow: 'rgba(252, 225, 203, 0.42)',
  faintText: 'rgba(249, 239, 232, 0.26)',
  field: 'rgba(249, 239, 232, 0.06)',
  fieldBorder: 'rgba(249, 239, 232, 0.16)',
  selectionGlow: 'rgba(252, 225, 203, 0.35)',

  sheet: '#1A3B5B',
  dialog: '#FFFCF8',
  scrim: 'rgba(2, 10, 18, 0.62)',
};

export const themes: Record<Appearance, Theme> = {
  light: {
    appearance: 'light',
    colors: cream,
    statusBar: 'dark',
    keyboard: 'light',
  },
  dark: {
    appearance: 'dark',
    colors: navy,
    statusBar: 'light',
    keyboard: 'dark',
  },
};
