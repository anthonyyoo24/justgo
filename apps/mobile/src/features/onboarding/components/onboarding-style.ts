import { Platform, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { themes } from '../../../theme/palettes';
import { fontFamilies } from '../../../theme/tokens';

const navy = themes.dark.colors;

/**
 * The navy onboarding boards' values (JG 1–43). The flow always draws navy,
 * so the board's colours that the theme has no name for live here.
 */
export const onboardingColors = {
  background: navy.background,
  text: navy.text,
  muted: navy.mutedText,
  peach: navy.primary,
  peachLip: navy.primaryLip,
  onPeach: navy.onPrimary,
  backBorder: 'rgba(249, 239, 232, 0.22)',
  track: 'rgba(249, 239, 232, 0.16)',
  rowBorder: 'rgba(249, 239, 232, 0.13)',
  rowFill: 'rgba(249, 239, 232, 0.06)',
  rowLip: 'rgba(3, 12, 22, 0.42)',
  pickedFill: 'rgba(252, 225, 203, 0.13)',
  emptyCheck: 'rgba(249, 239, 232, 0.30)',
  field: 'rgba(11, 33, 51, 0.45)',
  fieldPlaceholder: 'rgba(249, 239, 232, 0.50)',
  namePlaceholder: 'rgba(249, 239, 232, 0.44)',
  disabledFill: 'rgba(249, 239, 232, 0.09)',
  disabledText: 'rgba(249, 239, 232, 0.42)',
  bubble: '#1B3A57',
  green: '#5DBB89',
  onGreen: '#0B2133',
} as const;

export const displayFont = {
  fontFamily: fontFamilies.display,
  fontWeight: '700',
} as const;

/**
 * The boards set `text-wrap: balance` on centred loader text, so "A few quick
 * questions, Anthony." breaks as "A few quick" / "questions, Anthony." and
 * never leaves the name alone on a line. react-native-web passes CSS it does
 * not know straight to the DOM, so web balances the same way. React Native's
 * types have no `textWrap`, hence the cast. Native text cannot balance; iOS
 * gets `lineBreakStrategyIOS="push-out"` beside this, which keeps a single
 * word off the last line.
 */
export const balancedLines: TextStyle =
  Platform.OS === 'web'
    ? ({ textWrap: 'balance' } as unknown as TextStyle)
    : {};

/**
 * Board offsets measured from a 390×844 frame whose status bar is 50pt and
 * whose home indicator area is 34pt. A phone with deeper insets keeps the same
 * distance from them, and the web keeps the board's offsets.
 */
export function useBoardInsets() {
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'web' ? 50 : 0);
  const bottom = Math.max(insets.bottom, Platform.OS === 'web' ? 34 : 0);
  return {
    /** Where the board's `top: N` sits on this phone. */
    top: (boardTop: number) => top + boardTop - 50,
    /** Where the board's `bottom: N` sits on this phone. */
    bottom: (boardBottom: number) => bottom + boardBottom - 34,
  };
}
