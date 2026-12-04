import { colors } from './tokens';

export type Appearance = 'light' | 'dark';

/** A phone with no saved choice, or an unreadable one, shows navy. */
export const defaultAppearance: Appearance = 'dark';

/** One stop of a radial gradient, from its center (0) out to its edge (1). */
export type GradientStop = { offset: number; color: string };

/**
 * A board's soft bloom behind a screen's hero: a closest-side radial 470pt
 * wide, centered across the screen, `top` points below the screen top and
 * `height` tall.
 */
export type GroundBloom = {
  top: number;
  height: number;
  stops: readonly GradientStop[];
};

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
  /** Where that glow fades out, as a share of its radius (62% navy, 64% cream). */
  backgroundGlowReach: number;
  /** The top glow boards S1, U1 and V1 draw behind Settings, Account and Data. */
  settingsGlow: { color: string; reach: number };
  /** Each screen's bloom over the ground, or `null` where its board draws none. */
  groundBloom: Record<
    'progress' | 'active' | 'reflection' | 'openers',
    GroundBloom | null
  >;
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
  cardText: string;
  cardMutedText: string;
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
  /** The label of the chosen segment, which sits on `toggleOn`. */
  segmentSelectedText: string;

  tabBar: string;
  tabActive: string;
  /**
   * The floating tab pill and its "+" button (W1S1LF, W1S1LFC): the pill's
   * track, the selected item's fill and content, an unselected item's content,
   * and the round button's fill and icon.
   */
  tabPill: {
    track: string;
    selectedFill: string;
    selected: string;
    unselected: string;
    action: string;
    onAction: string;
  };
  chip: string;
  /** The lift under an unchosen feeling face; null where the board draws none. */
  feelingShadow: string | null;
  /** Quieter text on the ground that still reads at body size. */
  supportingText: string;
  /** A quiet pill beside the primary one, such as Skip, Give up or an unselected tab. */
  secondary: string;
  secondaryBorder: string;

  /** The active challenge's countdown ring: arc, track, light and caption. */
  timerRing: string;
  timerRingTrack: string;
  /**
   * The soft light around the ring, as CSS `drop-shadow` layers drawn in
   * order: the blur radius and color of each.
   */
  timerRingShadow: readonly { blur: number; color: string }[];
  timerRingLabel: string;
  /** The light disc inside the ring, drawn only in cream. */
  timerRingDisc: string;
  /**
   * The soft halo ring around the timer, 380pt across on a 236pt ring (AC1C),
   * from its center out. Empty where the board draws none.
   */
  timerRingHalo: readonly GradientStop[];
  /** The outline of the venue pill above the active opener's prompt. */
  activeVenueBorder: string;
  /**
   * The active page's prompt, venue pill and Give up text and icon: white in
   * navy (Anthony's note), the board's ink in cream.
   */
  activeText: string;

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
  /** The field's drop shadow, or `null` where its board draws none. */
  fieldShadow: string | null;
  /** Placeholder text inside a field. */
  fieldPlaceholder: string;
  /** The label under a choice, such as a reflection feeling, and the chosen one. */
  choiceLabel: string;
  choiceLabelSelected: string;
  /** The glow around a chosen choice, such as the reflection face ring. */
  selectionGlow: string;

  /** A bottom sheet over the scrim, such as iCloud Sync. Its text is `text`. */
  sheet: string;
  /**
   * The Day sheet that rises from the Progress ground: the scrim behind it, its
   * top and bottom fill, top edge and its width, lift shadow (a CSS box
   * shadow), top glow (radial stops from the center out), grabber, the
   * fill of its round Cancel control, the fill of its edit box and of its
   * feeling chips, the Edit pill outline and fill, and an empty
   * feeling chip's dashed outline, text and dashed circle.
   */
  groundSheet: {
    scrim: string;
    fill: readonly [string, string];
    edge: string;
    edgeWidth: number;
    shadow: string;
    glow: readonly { offset: number; color: string }[];
    grabber: string;
    controlFill: string;
    raisedFill: string;
    /**
     * A recorded feeling chip's fill: the theme's light raised color at 8%
     * over the sheet, so the sheet's own color shows through in both themes.
     */
    chipFill: string;
    /** A recorded feeling chip's border width (1.5 in D2C, 1 in D2). */
    chipBorderWidth: number;
    pillBorder: string;
    pillFill: string;
    emptyBorder: string;
    emptyText: string;
    emptyMark: string;
    /** The focused reflection box's border and its 4pt outer ring (D2E, D2EC). */
    editBorder: string;
    editRing: string;
    /** The reflection editor's Cancel pill border. */
    cancelBorder: string;
    /** A rep's round venue badge: fill, border and icon (D2VB1, D2VB1C). */
    venueFill: string;
    venueBorder: string;
    venueIcon: string;
  };
  /**
   * The shared bottom sheet (boards W1S1L-VP2 and Flow-O2-Sheet-phso, navy and
   * cream): the scrim behind it, its top and bottom fill, top edge and width,
   * lift shadow (a CSS box shadow), top glow, grabber, title and subtitle.
   */
  bottomSheet: {
    scrim: string;
    fill: readonly [string, string];
    edge: string;
    edgeWidth: number;
    shadow: string;
    glow: readonly GradientStop[];
    grabber: string;
    title: string;
    subtitle: string;
  };
  /**
   * A dialog in the Day sheet's material (boards LR1 and LR1N): its
   * outlined button, quiet destructive text and lift (a CSS box shadow).
   */
  sheetDialog: {
    outline: string;
    danger: string;
    shadow: string;
  };
  /** A place chip in a bottom sheet, idle and selected (VP2, phso). */
  venueChip: {
    fill: string;
    border: string;
    text: string;
    selectedFill: string;
    selectedBorder: string;
    selectedText: string;
  };
  /** A text field in a bottom sheet (phso): fill, border, typed and placeholder text. */
  sheetField: {
    fill: string;
    border: string;
    text: string;
    placeholder: string;
  };
  /**
   * The Openers page (W1S1LF, W1S1LFC): the round Settings button's fill, the
   * place pill's outline, and the one foreground for every text and icon on
   * the page. Anthony asked for that foreground in white in navy only; cream
   * keeps the board's ink. The streak fire keeps the boards' colors.
   * `sheetText` is the place sheet's title and unpicked chips: white in navy
   * (Anthony's note), the board's ink in cream.
   * `streakFill` and `streakBorder` hold the streak pill behind the fire. In
   * cream the board's peach pill vanished into the peach glow, so Anthony
   * asked for it to stand apart; it takes the Settings gear's fill.
   */
  openers: {
    control: string;
    pillBorder: string;
    foreground: string;
    sheetText: string;
    streakFill: string;
    streakBorder: string;
  };
  /**
   * Settings, Account and Data (boards S1, U1, V1): the group label, the card
   * with its border, shadow and row divider, the chip behind each row icon and
   * the delete chip, row label and subtitle, the trailing chevron and the
   * delete one, the note under a group, and the switch knob's shadow.
   */
  settings: {
    sectionLabel: string;
    card: string;
    cardBorder: string;
    cardShadow: string;
    divider: string;
    chip: string;
    dangerChip: string;
    label: string;
    subtitle: string;
    chevron: string;
    /** The cooler chevron board V1 draws on the Data rows. */
    dataChevron: string;
    dangerChevron: string;
    footnote: string;
    /** The ring around a small round control in a row, such as a social link. */
    controlBorder: string;
    knobShadow: string;
    /** Cancel subscription under the plan card (MS1, MS1C). */
    cancelLink: string;
    /** CURRENT PLAN on the plan card, which stays cream in both themes (MS1, MS1C). */
    planEyebrow: string;
  };
  /**
   * Progress (boards P1, P1C): the "Current streak" label, the Best streak and
   * Total reps labels and the rule between them, the month card's number,
   * supporting text, border and shadow, the legend's rule, the hint under the
   * card, and today's fill and glow. A null fill keeps `chip`.
   */
  progress: {
    /**
     * The month and year, and the numbers of active days: white in navy
     * (Anthony's note), the board's ink in cream.
     */
    calendarText: string;
    streakLabel: string;
    metricLabel: string;
    divider: string;
    summaryNumber: string;
    summaryText: string;
    summaryBorder: string;
    summaryShadow: string | null;
    legendRule: string;
    hint: string;
    monthButton: string;
    monthButtonBorder: string;
    weekday: string;
    idleDay: string;
    /** A closest-side radial from today's center out to its ring. */
    todayFill: readonly GradientStop[] | null;
    todayGlow: string;
  };
  /**
   * Daily reminder rows (board JG-OB-navy-14t2) and the time wheel on their
   * sheet (14t2b): an on row and an off row, the slot icons on their chips,
   * the switch, and the wheel's text and selection band.
   */
  reminderRow: {
    onFill: string;
    onBorder: string;
    offFill: string;
    offBorder: string;
    lip: string;
    label: string;
    time: string;
    offTime: string;
    chevron: string;
    switchOn: string;
    switchOnKnob: string;
    switchOff: string;
    switchOffKnob: string;
    morning: string;
    midday: string;
    evening: string;
    wheelText: string;
    wheelBand: string;
  };
  /** The confirmation dialog card, whiter than `card` in navy. */
  dialog: string;
  /** The dialog's message text, its Cancel outline and its lift. */
  dialogMessage: string;
  dialogBorder: string;
  dialogShadow: string;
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
  backgroundGlowReach: 0.64,
  settingsGlow: { color: 'rgba(244, 185, 140, 0.75)', reach: 0.62 },
  // Boards P1C, AC1C and R3. CSS fades to a see-through color in
  // premultiplied space; SVG does not, so each last stop keeps the peach hue.
  groundBloom: {
    progress: {
      top: -6,
      height: 300,
      stops: [
        { offset: 0, color: 'rgba(241, 164, 113, 0.74)' },
        { offset: 0.45, color: 'rgba(246, 192, 152, 0.49)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
    active: {
      top: -40,
      height: 540,
      stops: [
        { offset: 0, color: 'rgba(241, 164, 113, 0.50)' },
        { offset: 0.64, color: 'rgba(246, 192, 152, 0.33)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
    reflection: {
      top: -60,
      height: 500,
      stops: [
        { offset: 0, color: 'rgba(241, 164, 113, 0.50)' },
        { offset: 0.64, color: 'rgba(246, 192, 152, 0.33)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
    // W1S1LFC blooms behind the opener as AC1C does behind the timer.
    openers: {
      top: -40,
      height: 540,
      stops: [
        { offset: 0, color: 'rgba(241, 164, 113, 0.50)' },
        { offset: 0.64, color: 'rgba(246, 192, 152, 0.33)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
  },
  text: colors.ink,
  mutedText: '#6A7B8C',
  sectionLabel: '#C8603F',
  errorText: '#8B1E32',
  groundBorder: '#E6D2C1',
  groundRaised: '#FFFCF8',

  card: '#FFFCF8',
  cardBorder: '#E6D2C1',
  cardText: colors.ink,
  cardMutedText: '#6B809B',
  divider: colors.border,
  iconChip: colors.peach,
  danger: '#B3261E',
  dangerSoft: '#F6DAD3',

  // Every cream board fills its primary pill navy with cream text.
  primary: colors.navy,
  primaryLip: colors.navyBorder,
  onPrimary: colors.cream,
  outline: colors.border,
  // Board S1C: a navy switch and chosen segment with a cream label.
  toggleOn: colors.navy,
  toggleOff: '#E0D2C5',
  toggleKnob: '#FFFCF8',
  segmentTrack: '#F1E2D6',
  segmentInactive: '#5A6B7C',
  segmentSelectedText: colors.cream,

  tabBar: colors.navy,
  tabActive: colors.cream,
  tabPill: {
    track: 'rgba(16, 44, 73, 0.08)',
    selectedFill: 'rgba(16, 44, 73, 0.13)',
    selected: colors.ink,
    unselected: '#4F6176',
    action: colors.navy,
    onAction: colors.cream,
  },
  chip: colors.peach,
  feelingShadow: '0px 2px 6px rgba(110, 70, 40, 0.1)',
  supportingText: '#4A5E72',
  secondary: '#FFFCF8',
  secondaryBorder: '#E0D2C5',

  timerRing: colors.navy,
  timerRingTrack: '#EAD9C9',
  timerRingShadow: [
    { blur: 5, color: 'rgba(233, 140, 106, 0.6)' },
    { blur: 16, color: 'rgba(244, 164, 108, 0.4)' },
  ],
  timerRingLabel: '#4A5E72',
  timerRingDisc: 'rgba(255, 252, 248, 0.95)',
  timerRingHalo: [
    { offset: 0.52, color: 'rgba(255, 252, 248, 0)' },
    { offset: 0.64, color: 'rgba(244, 164, 108, 0.18)' },
    { offset: 0.78, color: 'rgba(252, 225, 203, 0.26)' },
    { offset: 1, color: 'rgba(252, 225, 203, 0)' },
  ],
  activeVenueBorder: 'rgba(16, 44, 73, 0.22)',
  activeText: colors.ink,

  panel: '#FFFCF8',
  panelBorder: '#E6D2C1',
  ring: 'rgba(20, 47, 70, 0.34)',
  glow: 'rgba(241, 164, 113, 0.6)',
  faintText: '#98A3AE',
  field: '#FFFCF8',
  fieldBorder: '#E6D2C1',
  // Board R3.
  fieldShadow: '0 10px 24px rgba(110, 70, 40, 0.10)',
  fieldPlaceholder: '#6A7B8C',
  choiceLabel: '#4A5E72',
  choiceLabelSelected: colors.ink,
  selectionGlow: 'transparent',

  sheet: colors.peach,
  // Boards D2C and D2EC.
  groundSheet: {
    scrim: 'rgba(16, 44, 73, 0.34)',
    fill: [colors.cream, colors.cream],
    edge: '#E6D2C1',
    edgeWidth: 1.5,
    shadow: '0px -16px 36px rgba(60, 40, 25, 0.16)',
    glow: [
      { offset: 0, color: 'rgba(241, 164, 113, 0.5)' },
      { offset: 0.64, color: 'rgba(246, 192, 152, 0.33)' },
      { offset: 1, color: 'rgba(252, 225, 203, 0)' },
    ],
    grabber: '#D9C6B5',
    controlFill: '#FFFCF8',
    raisedFill: '#FFFCF8',
    // Navy's chip veil in the cream palette: its raised white at 8%.
    chipFill: 'rgba(255, 252, 248, 0.08)',
    chipBorderWidth: 1.5,
    pillBorder: '#E6D2C1',
    pillFill: '#FFFCF8',
    emptyBorder: '#E6D2C1',
    emptyText: '#4A5E72',
    emptyMark: '#4A5E72',
    editBorder: '#C8603F',
    editRing: 'rgba(200, 96, 63, 0.12)',
    cancelBorder: '#E6D2C1',
    venueFill: colors.peach,
    venueBorder: '#F2CBAE',
    venueIcon: colors.ink,
  },
  // Boards W1S1L-VP2C and Flow-O2-Sheet-phsoC.
  bottomSheet: {
    scrim: 'rgba(16, 44, 73, 0.4)',
    fill: ['#FBF4EE', '#F7EDE4'],
    edge: 'rgba(16, 44, 73, 0.1)',
    edgeWidth: 1,
    shadow: '0px -18px 40px rgba(16, 44, 73, 0.18)',
    glow: [
      { offset: 0, color: 'rgba(241, 164, 113, 0.46)' },
      { offset: 0.58, color: 'rgba(246, 192, 152, 0.26)' },
      { offset: 1, color: 'rgba(252, 225, 203, 0)' },
    ],
    grabber: 'rgba(16, 44, 73, 0.2)',
    title: colors.ink,
    subtitle: '#40546A',
  },
  // Board LR1. Anthony asked for a Keep editing outline a little darker than
  // the editor's Cancel outline (#E6D2C1), not a dark one (2026-12-02).
  sheetDialog: {
    outline: '#D2B8A2',
    danger: '#B3261E',
    shadow: '0px 24px 60px rgba(2, 10, 18, 0.35)',
  },
  venueChip: {
    fill: '#FFFCF8',
    border: '#E0D2C5',
    text: colors.ink,
    selectedFill: colors.navy,
    selectedBorder: colors.navy,
    selectedText: colors.cream,
  },
  sheetField: {
    fill: '#FFFCF8',
    border: '#E0D2C5',
    text: colors.ink,
    placeholder: '#7A8A9B',
  },
  openers: {
    control: 'rgba(16, 44, 73, 0.07)',
    pillBorder: 'rgba(16, 44, 73, 0.22)',
    foreground: colors.ink,
    sheetText: colors.ink,
    streakFill: 'rgba(16, 44, 73, 0.07)',
    streakBorder: 'rgba(16, 44, 73, 0)',
  },
  settings: {
    sectionLabel: '#C8603F',
    card: '#FFFCF8',
    cardBorder: '#E6D2C1',
    cardShadow: '0 8px 20px rgba(110, 70, 40, 0.08)',
    divider: '#EADCCF',
    chip: '#FCE1CB',
    dangerChip: '#F6DAD3',
    label: colors.ink,
    subtitle: '#4A5E72',
    chevron: '#9A8676',
    dataChevron: '#9AA7B4',
    dangerChevron: '#C98A80',
    footnote: '#4A5E72',
    controlBorder: '#E0D2C5',
    knobShadow: '0 2px 5px rgba(0, 0, 0, 0.22)',
    cancelLink: '#A33F25',
    planEyebrow: '#C8603F',
  },
  reminderRow: {
    onFill: '#FFFCF8',
    onBorder: 'rgba(200, 96, 63, 0.45)',
    offFill: 'rgba(255, 252, 248, 0.55)',
    offBorder: '#E6D2C1',
    lip: '0 3px 0 rgba(110, 70, 40, 0.12)',
    label: '#4A5E72',
    time: colors.ink,
    offTime: 'rgba(16, 44, 73, 0.45)',
    chevron: '#9A8676',
    switchOn: '#C8603F',
    switchOnKnob: '#FFFCF8',
    switchOff: 'rgba(16, 44, 73, 0.14)',
    switchOffKnob: colors.white,
    morning: '#D97A3A',
    midday: '#C9952A',
    evening: '#5F86B3',
    wheelText: colors.ink,
    wheelBand: 'rgba(16, 44, 73, 0.07)',
  },
  progress: {
    calendarText: colors.ink,
    streakLabel: colors.ink,
    metricLabel: '#4A5E72',
    divider: '#E0D2C5',
    summaryNumber: colors.ink,
    summaryText: '#4A5E72',
    summaryBorder: '#E6D2C1',
    summaryShadow: '0 10px 24px rgba(110, 70, 40, 0.08)',
    legendRule: 'rgba(16, 44, 73, 0.16)',
    hint: '#4A5E72',
    monthButton: '#FFFCF8',
    monthButtonBorder: '#E6D2C1',
    weekday: '#6A7B8C',
    idleDay: '#6A7B8C',
    todayFill: [
      { offset: 0, color: '#FFFCF8' },
      { offset: 0.6, color: '#FFF3E8' },
      { offset: 1, color: colors.peach },
    ],
    todayGlow:
      '0 0 6px 1px rgba(233, 140, 106, 0.6), 0 0 18px 5px rgba(244, 164, 108, 0.38)',
  },
  // Board U1DC draws the same warm dialog card as U1D, on a navy-tinted scrim.
  dialog: '#FFFCF8',
  dialogMessage: '#4A5E72',
  dialogBorder: '#D8C6B6',
  dialogShadow: '0px 24px 60px rgba(2, 10, 18, 0.35)',
  scrim: 'rgba(16, 44, 73, 0.42)',
};

// Navy comes from the navy boards (A5, AC1, R1, P1, D2, S1, U1, V1). Cards
// stay cream on the navy ground.
const navy: ThemeColors = {
  background: colors.navy,
  backgroundGradient: ['#1A3B5B', colors.navy, '#0B2133'],
  backgroundGlow: 'rgba(252, 225, 203, 0.30)',
  backgroundGlowReach: 0.62,
  settingsGlow: { color: 'rgba(252, 225, 203, 0.30)', reach: 0.62 },
  // Boards P1, AC1 and R1 fade to transparent black, which CSS blends in
  // premultiplied space; SVG does not, so each last stop keeps the peach hue.
  groundBloom: {
    progress: {
      top: 40,
      height: 300,
      stops: [
        { offset: 0, color: 'rgba(252, 225, 203, 0.20)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
    active: {
      top: 42,
      height: 420,
      stops: [
        { offset: 0, color: 'rgba(252, 225, 203, 0.20)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
    reflection: {
      top: 32,
      height: 380,
      stops: [
        { offset: 0, color: 'rgba(252, 225, 203, 0.18)' },
        { offset: 1, color: 'rgba(252, 225, 203, 0)' },
      ],
    },
    // W1S1LF draws no bloom.
    openers: null,
  },
  text: colors.cream,
  mutedText: 'rgba(249, 239, 232, 0.58)',
  sectionLabel: colors.peach,
  errorText: '#F59A8A',
  groundBorder: 'rgba(249, 239, 232, 0.12)',
  groundRaised: 'rgba(249, 239, 232, 0.07)',

  card: colors.cream,
  cardBorder: '#DDBFA6',
  cardText: colors.ink,
  cardMutedText: '#4A5E72',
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
  segmentSelectedText: colors.cream,

  tabBar: '#0B2133',
  tabActive: colors.cream,
  tabPill: {
    track: 'rgba(249, 239, 232, 0.09)',
    selectedFill: 'rgba(249, 239, 232, 0.17)',
    selected: colors.cream,
    unselected: 'rgba(249, 239, 232, 0.58)',
    action: colors.peach,
    onAction: colors.ink,
  },
  chip: 'rgba(252, 225, 203, 0.14)',
  feelingShadow: null,
  supportingText: 'rgba(249, 239, 232, 0.72)',
  secondary: 'transparent',
  secondaryBorder: 'rgba(249, 239, 232, 0.24)',

  timerRing: colors.peach,
  timerRingTrack: 'rgba(249, 239, 232, 0.12)',
  timerRingShadow: [{ blur: 10, color: 'rgba(252, 225, 203, 0.45)' }],
  timerRingLabel: colors.peach,
  timerRingDisc: 'transparent',
  timerRingHalo: [],
  activeVenueBorder: 'rgba(249, 239, 232, 0.26)',
  activeText: '#FFFFFF',

  panel: 'rgba(249, 239, 232, 0.06)',
  panelBorder: 'rgba(249, 239, 232, 0.14)',
  ring: 'rgba(252, 225, 203, 0.42)',
  glow: 'rgba(252, 225, 203, 0.42)',
  faintText: 'rgba(249, 239, 232, 0.26)',
  field: 'rgba(249, 239, 232, 0.06)',
  fieldBorder: 'rgba(249, 239, 232, 0.16)',
  // Board R1.
  fieldShadow: null,
  fieldPlaceholder: '#8FA3B6',
  choiceLabel: 'rgba(249, 239, 232, 0.66)',
  choiceLabelSelected: colors.peach,
  selectionGlow: 'rgba(252, 225, 203, 0.35)',

  sheet: '#1A3B5B',
  groundSheet: {
    scrim: 'rgba(4, 14, 24, 0.58)',
    fill: ['#183856', '#11293F'],
    edge: 'rgba(249, 239, 232, 0.14)',
    edgeWidth: 1,
    shadow: '0px -18px 40px rgba(2, 10, 18, 0.45)',
    glow: [
      { offset: 0, color: 'rgba(252, 225, 203, 0.2)' },
      { offset: 1, color: 'rgba(252, 225, 203, 0)' },
    ],
    grabber: 'rgba(249, 239, 232, 0.28)',
    controlFill: 'transparent',
    raisedFill: 'rgba(249, 239, 232, 0.08)',
    chipFill: 'rgba(249, 239, 232, 0.08)',
    chipBorderWidth: 1,
    pillBorder: 'rgba(249, 239, 232, 0.2)',
    pillFill: 'transparent',
    emptyBorder: 'rgba(249, 239, 232, 0.24)',
    emptyText: 'rgba(249, 239, 232, 0.64)',
    emptyMark: 'rgba(249, 239, 232, 0.64)',
    editBorder: 'rgba(252, 225, 203, 0.7)',
    editRing: 'rgba(252, 225, 203, 0.1)',
    cancelBorder: 'rgba(249, 239, 232, 0.24)',
    venueFill: 'rgba(252, 225, 203, 0.14)',
    venueBorder: 'rgba(252, 225, 203, 0.34)',
    venueIcon: colors.peach,
  },
  // Boards W1S1L-VP2 and Flow-O2-Sheet-phso.
  bottomSheet: {
    scrim: 'rgba(4, 14, 24, 0.58)',
    fill: ['#183856', '#11293F'],
    edge: 'rgba(249, 239, 232, 0.14)',
    edgeWidth: 1,
    shadow: '0px -18px 40px rgba(2, 10, 18, 0.45)',
    glow: [
      { offset: 0, color: 'rgba(252, 225, 203, 0.2)' },
      { offset: 1, color: 'rgba(252, 225, 203, 0)' },
    ],
    grabber: 'rgba(249, 239, 232, 0.28)',
    title: colors.cream,
    subtitle: 'rgba(249, 239, 232, 0.72)',
  },
  // Board LR1N.
  sheetDialog: {
    outline: 'rgba(249, 239, 232, 0.2)',
    danger: '#F4A399',
    shadow: '0px 24px 60px rgba(2, 10, 18, 0.45)',
  },
  venueChip: {
    fill: 'rgba(249, 239, 232, 0.06)',
    border: 'rgba(249, 239, 232, 0.18)',
    text: colors.cream,
    selectedFill: colors.peach,
    selectedBorder: colors.peach,
    selectedText: colors.ink,
  },
  sheetField: {
    fill: 'rgba(249, 239, 232, 0.06)',
    border: 'rgba(249, 239, 232, 0.16)',
    text: colors.cream,
    placeholder: '#8FA3B6',
  },
  openers: {
    control: 'rgba(249, 239, 232, 0.10)',
    pillBorder: 'rgba(249, 239, 232, 0.26)',
    foreground: '#FFFFFF',
    sheetText: '#FFFFFF',
    streakFill: 'rgba(252, 225, 203, 0.14)',
    streakBorder: 'rgba(252, 225, 203, 0)',
  },
  settings: {
    sectionLabel: colors.peach,
    card: colors.cream,
    cardBorder: '#DDBFA6',
    cardShadow: '0 14px 30px rgba(2, 10, 18, 0.28)',
    divider: '#E0D2C5',
    chip: colors.peach,
    dangerChip: '#F6DAD3',
    label: colors.ink,
    subtitle: '#4A5E72',
    chevron: '#9A8676',
    dataChevron: '#9AA7B4',
    dangerChevron: '#C98A80',
    footnote: 'rgba(249, 239, 232, 0.66)',
    controlBorder: '#E0D2C5',
    knobShadow: '0 2px 5px rgba(0, 0, 0, 0.22)',
    cancelLink: '#F4B98C',
    planEyebrow: '#C8603F',
  },
  reminderRow: {
    onFill: 'rgba(252, 225, 203, 0.08)',
    onBorder: 'rgba(252, 225, 203, 0.38)',
    offFill: 'rgba(249, 239, 232, 0.06)',
    offBorder: 'rgba(249, 239, 232, 0.13)',
    lip: '0 3px 0 rgba(3, 12, 22, 0.42)',
    label: 'rgba(249, 239, 232, 0.58)',
    time: colors.cream,
    offTime: 'rgba(249, 239, 232, 0.45)',
    chevron: 'rgba(249, 239, 232, 0.58)',
    switchOn: colors.peach,
    switchOnKnob: colors.ink,
    switchOff: 'rgba(249, 239, 232, 0.16)',
    switchOffKnob: 'rgba(249, 239, 232, 0.62)',
    morning: '#E8955A',
    midday: '#E8B84A',
    evening: '#8FB3D9',
    wheelText: colors.cream,
    wheelBand: 'rgba(249, 239, 232, 0.10)',
  },
  progress: {
    calendarText: '#FFFFFF',
    streakLabel: colors.peach,
    metricLabel: 'rgba(249, 239, 232, 0.6)',
    divider: 'rgba(249, 239, 232, 0.16)',
    summaryNumber: colors.peach,
    summaryText: 'rgba(249, 239, 232, 0.62)',
    summaryBorder: 'rgba(249, 239, 232, 0.12)',
    summaryShadow: null,
    legendRule: 'rgba(249, 239, 232, 0.18)',
    hint: 'rgba(249, 239, 232, 0.55)',
    monthButton: 'transparent',
    monthButtonBorder: 'rgba(249, 239, 232, 0.2)',
    weekday: 'rgba(249, 239, 232, 0.5)',
    idleDay: 'rgba(249, 239, 232, 0.55)',
    todayFill: null,
    todayGlow: '0 0 12px 1px rgba(252, 225, 203, 0.42)',
  },
  dialog: '#FFFCF8',
  dialogMessage: '#4A5E72',
  dialogBorder: '#D8C6B6',
  dialogShadow: '0px 24px 60px rgba(2, 10, 18, 0.35)',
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
