import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { fontFamilies } from '../../theme/tokens';
import {
  LineIcon,
  PaywallButton,
  PaywallScreen,
  TrialFooter,
  displayButtonLabel,
  paywallColors,
} from './PaywallLayout';

function ReminderBell() {
  return (
    <Svg
      testID="reminder-bell"
      width={130}
      height={130}
      viewBox="0 0 130 130"
      aria-hidden
    >
      <G transform="rotate(-8 62 70)">
        <Path
          d="M62 20c-4.5 0-8 3.5-8 8v3.2C36.8 35.5 26 50.6 26 68v22l-10.5 12.5c-2.3 2.8-.3 7 3.3 7h86.4c3.6 0 5.6-4.2 3.3-7L98 90V68c0-17.4-10.8-32.5-28-36.8V28c0-4.5-3.5-8-8-8z"
          fill={paywallColors.text}
        />
        <Path d="M49 112a13 13 0 0 0 26 0z" fill={paywallColors.text} />
      </G>
      <Circle cx={96} cy={32} r={21} fill={paywallColors.peach} />
      <SvgText
        x={96}
        y={41.5}
        textAnchor="middle"
        fontFamily={fontFamilies.semibold}
        fontWeight="600"
        fontSize={26}
        fill={paywallColors.ink}
      >
        1
      </SvgText>
    </Svg>
  );
}

/**
 * PW 2: asks to remind the person before the trial ends. Continue asks for
 * notification permission through `requestPermission`, then continues
 * whatever the answer, since the trial does not depend on the reminder.
 */
export function ReminderAskScreen({
  requestPermission,
  onContinue,
  onRestore,
  onBack,
}: {
  /** Asks for notification permission. A refusal or failure still continues. */
  requestPermission: () => Promise<unknown>;
  onContinue: () => void;
  onRestore: () => void;
  onBack?: (() => void) | undefined;
}) {
  const [busy, setBusy] = useState(false);
  const asking = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const continueTrial = async () => {
    if (asking.current) return;
    asking.current = true;
    setBusy(true);
    try {
      await requestPermission();
    } catch {
      // The reminder is optional. A failed ask never blocks the trial.
    } finally {
      asking.current = false;
      if (mounted.current) setBusy(false);
    }
    if (mounted.current) onContinue();
  };
  return (
    <PaywallScreen
      testID="paywall-reminder-ask"
      footer={
        <TrialFooter
          checkColor="rgba(249,239,232,0.40)"
          onRestore={onRestore}
          button={
            <PaywallButton
              label="Continue for FREE"
              busy={busy}
              onPress={() => {
                // continueTrial handles its own failures and always continues.
                void continueTrial();
              }}
              labelStyle={displayButtonLabel}
            />
          }
        />
      }
    >
      {onBack ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={9}
          onPress={onBack}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <LineIcon
            paths={['M15 5l-7 7 7 7']}
            size={26}
            color={paywallColors.muted}
          />
        </Pressable>
      ) : null}
      <View style={styles.content}>
        <Text accessibilityRole="header" style={styles.title}>
          {'We’ll send you\na reminder before your\nfree trial ends'}
        </Text>
        <View style={styles.bell}>
          <ReminderBell />
        </View>
      </View>
    </PaywallScreen>
  );
}

const styles = StyleSheet.create({
  back: {
    position: 'absolute',
    top: 21,
    left: 22,
    zIndex: 1,
  },
  pressed: { opacity: 0.65 },
  content: {
    // The board pins the title 167pt below the status bar, as PW 1 and PW 7
    // place their content from the top safe area, rather than centering it.
    // The board insets the title 30pt. 24pt keeps its three lines on web, where
    // Libre Baskerville is wider than the iOS Baskerville the board draws.
    paddingHorizontal: 24,
    paddingTop: 167,
  },
  title: {
    textAlign: 'center',
    color: paywallColors.text,
    fontFamily: fontFamilies.display,
    fontSize: 28,
    lineHeight: 34,
  },
  bell: { marginTop: 34, alignItems: 'center' },
});
