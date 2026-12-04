import { StyleSheet, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { colors, fontFamilies } from '../../theme/tokens';
import {
  LineIcon,
  PaywallButton,
  PaywallScreen,
  checkPath,
  paywallColors,
} from './PaywallLayout';

const peachAt = (alpha: number) => `rgba(252,225,203,${alpha})`;
const line = 'rgba(249,239,232,0.24)';

function ChallengesIcon() {
  return (
    <Svg width={34} height={34} viewBox="0 0 34 34" aria-hidden>
      <Rect
        x={5}
        y={8}
        width={17}
        height={22}
        rx={3}
        transform="rotate(-10 13 19)"
        fill={colors.feelingMuchLess}
      />
      <Rect
        x={12}
        y={5}
        width={17}
        height={22}
        rx={3}
        transform="rotate(8 20 16)"
        fill={colors.feelingLess}
      />
    </Svg>
  );
}

function ReviewingIcon() {
  return (
    <Svg width={34} height={34} viewBox="0 0 34 34" aria-hidden>
      <Rect
        x={6}
        y={4}
        width={19}
        height={26}
        rx={3}
        fill={colors.feelingMuchMore}
      />
      {[10, 15].map((y) => (
        <Rect
          key={y}
          x={10}
          y={y}
          width={11}
          height={2.4}
          rx={1.2}
          fill={colors.feelingMore}
        />
      ))}
      <Rect
        x={10}
        y={20}
        width={6}
        height={2.4}
        rx={1.2}
        fill={colors.feelingMore}
      />
      <G transform="rotate(35 25 21)">
        <Rect
          x={22.5}
          y={9}
          width={5}
          height={15}
          rx={1.2}
          fill={colors.feelingLess}
        />
        <Path d="M22.5 24h5L25 28.5z" fill={colors.feelingMuchLess} />
      </G>
    </Svg>
  );
}

function ProgressIcon() {
  return (
    <Svg width={34} height={34} viewBox="0 0 34 34" aria-hidden>
      <Path
        d="M17 3c1 5.5 9 8.5 9 17a9 9 0 0 1-18 0c0-4.5 2.4-7 4.4-9 .4 3 1.8 4.8 3.6 5.6C15.4 12 15 7.5 17 3z"
        fill={colors.feelingLess}
      />
      <Path
        d="M17 17c.6 2.6 4 3.8 4 7.4a4 4 0 0 1-8 0c0-2.4 1.6-3.6 2.4-4.4.2 1.2.8 1.8 1.6 2.2C16.7 20.6 16.4 18.8 17 17z"
        fill={colors.feelingMuchLess}
      />
    </Svg>
  );
}

const unlocked = [
  { label: 'Daily challenges', Icon: ChallengesIcon },
  { label: 'Reviewing your approaches', Icon: ReviewingIcon },
  { label: 'Progress tracking', Icon: ProgressIcon },
] as const;

/** The PRO mark: three nested rounded boxes that glow outward in peach. */
function ProBadge() {
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel="PRO"
      style={[styles.ring, styles.outer]}
    >
      <View style={[styles.ring, styles.middle]}>
        <View style={[styles.ring, styles.inner]}>
          <View style={styles.innerFill} />
          <Text maxFontSizeMultiplier={1} style={styles.pro}>
            PRO
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * PW 7: welcomes the person to JustGO PRO once their free trial starts, and
 * lists what it unlocked. The caller decides where Continue goes.
 */
export function WelcomeProScreen({ onContinue }: { onContinue: () => void }) {
  return (
    <PaywallScreen
      testID="paywall-welcome-pro"
      footer={
        <>
          <PaywallButton
            label="Continue"
            onPress={onContinue}
            labelStyle={styles.continueLabel}
          />
          <View
            testID="welcome-pro-dots"
            aria-hidden
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.dots}
          >
            {[0.58, 0.24, 0.24].map((alpha, index) => (
              <View
                key={index}
                style={[
                  styles.dot,
                  { backgroundColor: `rgba(249,239,232,${alpha})` },
                ]}
              />
            ))}
          </View>
        </>
      }
    >
      <View style={styles.content}>
        <ProBadge />
        <Text accessibilityRole="header" style={styles.title}>
          Welcome to JustGO PRO!
        </Text>
        <Text style={styles.subtitle}>
          Your free trial just started. Here’s everything you unlocked.
        </Text>
        <View style={styles.card}>
          {unlocked.map(({ label, Icon }, index) => (
            <View
              key={label}
              accessible
              accessibilityLabel={`${label}, unlocked`}
              style={[styles.cardRow, index > 0 && styles.cardDivider]}
            >
              <Icon />
              <Text style={styles.cardLabel}>{label}</Text>
              <View style={styles.check}>
                <LineIcon
                  paths={[checkPath]}
                  size={15}
                  color={paywallColors.ink}
                  strokeWidth={2.6}
                />
              </View>
            </View>
          ))}
        </View>
      </View>
    </PaywallScreen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, alignItems: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center' },
  outer: {
    marginTop: 93,
    width: 148,
    height: 110,
    borderRadius: 40,
    borderWidth: 7,
    borderColor: peachAt(0.1),
  },
  middle: {
    width: 120,
    height: 84,
    borderRadius: 30,
    borderWidth: 6,
    borderColor: peachAt(0.16),
  },
  inner: {
    width: 96,
    height: 60,
    borderRadius: 20,
    borderWidth: 5,
    borderColor: peachAt(0.24),
    overflow: 'hidden',
  },
  innerFill: {
    ...StyleSheet.absoluteFill,
    backgroundColor: peachAt(0.22),
  },
  pro: {
    color: paywallColors.peach,
    fontFamily: fontFamilies.extrabold,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0.5,
  },
  title: {
    marginTop: 38,
    textAlign: 'center',
    color: paywallColors.text,
    fontFamily: fontFamilies.extrabold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.5,
  },
  subtitle: {
    marginTop: 10,
    textAlign: 'center',
    color: paywallColors.muted,
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 21,
  },
  card: {
    marginTop: 36,
    alignSelf: 'stretch',
    borderWidth: 1.5,
    borderColor: line,
    borderRadius: 20,
    backgroundColor: 'rgba(249,239,232,0.07)',
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 19,
    paddingHorizontal: 16,
  },
  cardDivider: { borderTopWidth: 1.5, borderTopColor: line },
  cardLabel: {
    flex: 1,
    color: paywallColors.text,
    fontFamily: fontFamilies.extrabold,
    fontSize: 15.5,
    lineHeight: 20,
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: paywallColors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueLabel: {
    fontFamily: fontFamilies.extrabold,
    fontSize: 15.5,
    lineHeight: 20,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 7 },
  dot: { width: 7, height: 7, borderRadius: 3.5 },
});
