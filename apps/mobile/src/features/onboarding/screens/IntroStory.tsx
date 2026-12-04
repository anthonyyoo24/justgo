import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { FadeUp } from '../components/FadeUp';
import {
  displayFont,
  onboardingColors,
  useBoardInsets,
} from '../components/onboarding-style';
import { TapToContinueScreen } from '../components/TapToContinueScreen';

/** The amber that JG 2 and JG 3 pick their key words out in. */
const highlight = '#F2C29A';

/** The boards' entrance delays for the three lines, in ms. */
const lineDelays = { 1: 600, 2: 1050, 3: 1500 } as const;

/**
 * A word or phrase JG 2 and JG 3 draw in amber. In the heading it keeps the
 * heading's bold serif; in a line it turns semibold.
 */
export function Highlight({
  children,
  inLine = false,
}: {
  children: ReactNode;
  inLine?: boolean;
}) {
  return (
    <Text style={[{ color: highlight }, inLine && styles.lineHighlight]}>
      {children}
    </Text>
  );
}

/** One of a story's three lines, which fade up in their `order`. */
export function IntroLine({
  order,
  children,
}: {
  order: keyof typeof lineDelays;
  children: ReactNode;
}) {
  return (
    <FadeUp delay={lineDelays[order]} duration={700}>
      <ScaledText style={styles.lineText}>{children}</ScaledText>
    </FadeUp>
  );
}

/**
 * The bare story screens JG 2 and JG 3: a serif heading at the board's 150pt,
 * three lines from 330pt that fade up one after another, and the "tap to
 * continue" hint once they have all shown.
 */
export function IntroStory({
  title,
  children,
  accessibilityLabel,
}: {
  title: ReactNode;
  /** The three `IntroLine`s. */
  children: ReactNode;
  /** The whole screen's text for a screen reader, ending in the action. */
  accessibilityLabel: string;
}) {
  const board = useBoardInsets();
  return (
    <TapToContinueScreen
      accessibilityLabel={accessibilityLabel}
      hintDelay={2400}
    >
      <View style={[styles.column, { top: board.top(150) }]}>
        <FadeUp delay={100} duration={700} style={styles.title}>
          <ScaledText accessibilityRole="header" style={styles.titleText}>
            {title}
          </ScaledText>
        </FadeUp>
        <View style={styles.lines}>{children}</View>
      </View>
    </TapToContinueScreen>
  );
}

const styles = StyleSheet.create({
  column: { position: 'absolute', left: 28, right: 28 },
  // The lines start at the board's 330pt, 180pt below the heading's top. A
  // heading that larger text makes taller pushes them down instead.
  title: { minHeight: 180 },
  titleText: {
    ...displayFont,
    fontSize: 27,
    lineHeight: 27 * 1.36,
    letterSpacing: -0.3,
    color: onboardingColors.text,
  },
  lines: { paddingRight: 8, gap: 14 },
  lineText: {
    fontFamily: fontFamilies.medium,
    fontSize: 17,
    lineHeight: 17 * 1.45,
    color: onboardingColors.text,
  },
  lineHighlight: { fontFamily: fontFamilies.semibold },
});
