import { useId, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import Svg, {
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { ExternalLinkButton } from '../../components/ExternalLinkButton';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { getLegalLinks } from '../../lib/legal-links';
import { stopPaint } from '../../theme/stop-paint';
import { colors, fontFamilies, layout } from '../../theme/tokens';

/**
 * The paywall boards draw every screen in navy, whatever the appearance
 * setting, so these screens read fixed colors rather than the theme.
 */
export const paywallColors = {
  background: colors.navy,
  text: colors.cream,
  muted: 'rgba(249,239,232,0.58)',
  peach: colors.peach,
  ink: colors.ink,
  lip: '#DDAF8A',
} as const;

// The boards paint `radial-gradient(ellipse 110% 50% at 50% 0%, glow 0,
// transparent 62%)` over a linear gradient stopped at 0, 50% and 100%. SVG on
// the web ignores a radial gradient's `rx` and `ry`, so the glow is a circle
// of radius 55 in a 50 x 110 box stretched over the screen: 55 is 110% of 50
// and 50% of 110.
const box = { width: 50, height: 110 };
const gradient = ['#1A3B5B', '#142F46', '#0B2133'] as const;
const glow = 'rgba(252,225,203,0.16)';
const glowReach = 0.62;

function PaywallGround() {
  const id = `paywall-ground-${useId().replace(/[^A-Za-z0-9_-]/g, '')}`;
  return (
    <View
      testID="paywall-ground"
      aria-hidden
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
    >
      <Svg
        style={StyleSheet.absoluteFill}
        width="100%"
        height="100%"
        viewBox={`0 0 ${box.width} ${box.height}`}
        preserveAspectRatio="none"
      >
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" {...stopPaint(gradient[0])} />
            <Stop offset="0.5" {...stopPaint(gradient[1])} />
            <Stop offset="1" {...stopPaint(gradient[2])} />
          </LinearGradient>
          <RadialGradient
            id={`${id}-glow`}
            gradientUnits="userSpaceOnUse"
            cx={box.width / 2}
            cy={0}
            r={55}
          >
            <Stop offset="0" {...stopPaint(glow)} />
            <Stop offset={glowReach} {...stopPaint(glow, 0)} />
          </RadialGradient>
        </Defs>
        <Rect width={box.width} height={box.height} fill={`url(#${id})`} />
        <Rect
          width={box.width}
          height={box.height}
          fill={`url(#${id}-glow)`}
        />
      </Svg>
    </View>
  );
}

/**
 * A full paywall screen: the navy ground, light status bar text, the content
 * from the top safe area and the footer 30pt above the bottom edge. The
 * content scrolls when large text makes it taller than the screen.
 */
export function PaywallScreen({
  children,
  footer,
  testID,
}: {
  children: ReactNode;
  footer: ReactNode;
  testID?: string;
}) {
  return (
    <SafeAreaView
      testID={testID}
      style={styles.safe}
      edges={['top', 'left', 'right']}
    >
      <StatusBar style="light" />
      <PaywallGround />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.column}>
          <View style={styles.body}>{children}</View>
          <View style={styles.footer}>{footer}</View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

/** A stroked 24 x 24 icon, as the boards draw their line icons. */
export function LineIcon({
  paths,
  size,
  color,
  strokeWidth = 2,
}: {
  paths: readonly string[];
  size: number;
  color: string;
  strokeWidth?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {paths.map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

export const checkPath = 'M5 12.5l4.5 4.5L19 7.5';

/** The boards' peach call to action: 56pt tall with a darker lip below. */
export function PaywallButton({
  label,
  onPress,
  busy = false,
  labelStyle,
  trailing,
}: {
  label: string;
  onPress: () => void;
  busy?: boolean;
  labelStyle: StyleProp<TextStyle>;
  trailing?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: busy, busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        (pressed || busy) && styles.pressed,
      ]}
    >
      <Text
        maxFontSizeMultiplier={1.6}
        style={[styles.buttonLabel, labelStyle]}
      >
        {label}
      </Text>
      {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
    </Pressable>
  );
}

export const displayButtonLabel = {
  fontFamily: fontFamilies.display,
  fontSize: 20,
  lineHeight: 26,
} as const;

/**
 * The trial footer of the explainer and the reminder ask: no payment is due,
 * the call to action, and Terms, Privacy Policy and Restore.
 */
export function TrialFooter({
  checkColor,
  button,
  onRestore,
}: {
  checkColor: string;
  button: ReactNode;
  onRestore: () => void;
}) {
  const legal = getLegalLinks();
  return (
    <>
      <View style={styles.noPayment}>
        <LineIcon
          paths={[checkPath]}
          size={20}
          color={checkColor}
          strokeWidth={2.2}
        />
        <Text style={styles.noPaymentLabel}>No payment due now</Text>
      </View>
      {button}
      <View style={styles.links}>
        <ExternalLinkButton
          label="Terms"
          url={legal.terms}
          failureMessage="Couldn’t open the Terms of Use. Please try again."
          channel="activity"
          hitSlop={12}
          style={styles.link}
        >
          <Text style={styles.linkLabel}>Terms</Text>
        </ExternalLinkButton>
        <Text aria-hidden style={styles.linkLabel}>
          ·
        </Text>
        <ExternalLinkButton
          label="Privacy Policy"
          url={legal.privacy}
          failureMessage="Couldn’t open the Privacy Policy. Please try again."
          channel="activity"
          hitSlop={12}
          style={styles.link}
        >
          <Text style={styles.linkLabel}>Privacy Policy</Text>
        </ExternalLinkButton>
        <Text aria-hidden style={styles.linkLabel}>
          ·
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Restore"
          hitSlop={12}
          onPress={onRestore}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.linkLabel}>Restore</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: paywallColors.background },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: {
    flexGrow: 1,
    width: '100%',
    maxWidth: layout.maxContentWidth,
    paddingBottom: 30,
  },
  body: { flexGrow: 1 },
  footer: { paddingHorizontal: 24, gap: 22, paddingTop: 22 },
  button: {
    minHeight: 56,
    borderRadius: 12,
    backgroundColor: paywallColors.peach,
    boxShadow: `0px 3px 0px ${paywallColors.lip}`,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 48,
    paddingVertical: 8,
  },
  buttonLabel: { color: paywallColors.ink, textAlign: 'center' },
  trailing: {
    position: 'absolute',
    right: 18,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.65 },
  noPayment: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  noPaymentLabel: {
    color: paywallColors.text,
    fontFamily: fontFamilies.regular,
    fontSize: 17,
    lineHeight: 22,
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 9,
  },
  link: { minHeight: 0, paddingVertical: 0 },
  linkLabel: {
    color: paywallColors.muted,
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
  },
});
