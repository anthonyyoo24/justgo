import { useEffect, useState, type ReactNode } from 'react';
import {
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ground } from '../../../components/Ground';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import { useOnboarding } from '../OnboardingProvider';
import {
  displayFont,
  onboardingColors,
  useBoardInsets,
} from './onboarding-style';

/** The Continue button's height plus its lip and a gap above it. */
const footerReserve = 52 + 4 + 24;

/**
 * One onboarding screen: the navy ground, the Back button and progress bar on
 * a `bar` step, a scrolling body with the title and subtitle, and a footer
 * pinned where the boards draw Continue.
 *
 * - `wide` uses the 18pt margins of the fact and chart boards instead of 36.
 * - `contentTop` moves the body's top from the boards' usual 140.
 * - `titleStyle` adjusts the title, such as n39's and n40's 21pt.
 * - `footerAboveKeyboard` lifts the footer 16pt above an open keyboard (02).
 * - `fill` stretches the body to the screen's height, so a child with
 *   `flexGrow` can centre itself or push a line down to the footer.
 */
export function OnboardingScaffold({
  title,
  subtitle,
  children,
  footer,
  wide = false,
  contentTop = 140,
  titleStyle,
  footerAboveKeyboard = false,
  fill = false,
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
  contentTop?: number;
  titleStyle?: StyleProp<TextStyle>;
  footerAboveKeyboard?: boolean;
  fill?: boolean;
}) {
  const { progress, canGoBack, back } = useOnboarding();
  const board = useBoardInsets();
  const keyboard = useKeyboardHeight(footerAboveKeyboard);
  const margin = wide ? 18 : 36;
  return (
    <View style={styles.screen}>
      <Ground />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: fill ? 1 : undefined,
          paddingTop: board.top(contentTop),
          paddingHorizontal: margin,
          paddingBottom: footer
            ? board.bottom(48) + footerReserve
            : board.bottom(48),
        }}
      >
        {title !== undefined && (
          <ScaledText
            accessibilityRole="header"
            style={[styles.title, titleStyle]}
          >
            {title}
          </ScaledText>
        )}
        {subtitle !== undefined && (
          <ScaledText style={styles.subtitle}>{subtitle}</ScaledText>
        )}
        {children}
      </ScrollView>
      {progress && (
        <View style={[styles.header, { top: board.top(64) }]}>
          {canGoBack ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              hitSlop={4}
              onPress={back}
              style={styles.back}
            >
              <Svg
                width={18}
                height={18}
                viewBox="0 0 24 24"
                fill="none"
                stroke={onboardingColors.text}
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <Path d="M15 18l-6-6 6-6" />
              </Svg>
            </Pressable>
          ) : (
            <View style={styles.backSpace} />
          )}
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={`Step ${progress.step} of ${progress.of}`}
            accessibilityValue={{
              min: 0,
              max: progress.of,
              now: progress.step,
            }}
            style={styles.track}
          >
            <View
              style={[
                styles.fill,
                { width: `${Math.round(progress.fraction * 100)}%` },
              ]}
            />
          </View>
        </View>
      )}
      {footer !== undefined && (
        <View
          style={[
            styles.footer,
            { bottom: keyboard > 0 ? keyboard + 16 : board.bottom(48) },
          ]}
        >
          {footer}
        </View>
      )}
    </View>
  );
}

/**
 * The open iOS keyboard's height, or 0 while it is closed or not tracked.
 * Android resizes the window for the keyboard itself, and the web has none.
 */
function useKeyboardHeight(track: boolean) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    if (!track || Platform.OS !== 'ios') return;
    const shown = Keyboard.addListener('keyboardWillShow', (event) =>
      setHeight(event.endCoordinates.height),
    );
    const hidden = Keyboard.addListener('keyboardWillHide', () => setHeight(0));
    return () => {
      shown.remove();
      hidden.remove();
      setHeight(0);
    };
  }, [track]);
  return height;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: onboardingColors.background },
  header: {
    position: 'absolute',
    left: 18,
    right: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  back: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: onboardingColors.backBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backSpace: { width: 36, height: 36 },
  track: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    backgroundColor: onboardingColors.track,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: onboardingColors.peach,
  },
  title: {
    ...displayFont,
    fontSize: 23,
    lineHeight: 30,
    letterSpacing: -0.2,
    color: onboardingColors.text,
  },
  subtitle: {
    marginTop: 10,
    fontFamily: fontFamilies.medium,
    fontSize: 14.5,
    lineHeight: 21,
    color: onboardingColors.muted,
  },
  footer: { position: 'absolute', left: 18, right: 18 },
});
