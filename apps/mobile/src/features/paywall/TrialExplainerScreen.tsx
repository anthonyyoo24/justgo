import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { stopPaint } from '../../theme/stop-paint';
import { fontFamilies } from '../../theme/tokens';
import {
  LineIcon,
  PaywallButton,
  PaywallScreen,
  TrialFooter,
  displayButtonLabel,
  paywallColors,
} from './PaywallLayout';
import { billingDateLabel, reminderDay, trialDays } from './trial';

const icons = {
  lock: [
    'M5 13.2a2.2 2.2 0 0 1 2.2-2.2h9.6a2.2 2.2 0 0 1 2.2 2.2v5.6a2.2 2.2 0 0 1-2.2 2.2H7.2A2.2 2.2 0 0 1 5 18.8z',
    'M8.5 11V8a3.5 3.5 0 0 1 6.6-1.6',
  ],
  bell: [
    'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.8H5z',
    'M10 20.5a2 2 0 0 0 4 0',
  ],
  crown: ['M4 8.5l4.2 3.8L12 6l3.8 6.3L20 8.5l-1.8 10H5.8z'],
  arrow: ['M5 12h14M13 6l6 6-6 6'],
} as const;

type Step = {
  icon: keyof typeof icons;
  title: string;
  body: string;
  last?: boolean;
};

/** The last step's bar fades from peach as the timeline runs past billing. */
function FadingBar() {
  return (
    <Svg
      testID="trial-billing-bar"
      style={StyleSheet.absoluteFill}
      width="100%"
      height="100%"
      viewBox="0 0 12 100"
      preserveAspectRatio="none"
    >
      <Defs>
        <LinearGradient id="trial-billing-fade" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" {...stopPaint('rgba(252,225,203,0.75)')} />
          <Stop offset="1" {...stopPaint('rgba(252,225,203,0.15)')} />
        </LinearGradient>
      </Defs>
      <Rect width={12} height={100} fill="url(#trial-billing-fade)" />
    </Svg>
  );
}

function TimelineRow({ icon, title, body, last = false }: Step) {
  return (
    <View
      accessible
      accessibilityLabel={`${title}. ${body}`}
      style={[styles.row, { minHeight: last ? 118 : 86 }]}
    >
      <View style={styles.rail}>
        <View
          style={[
            styles.bar,
            last
              ? { bottom: 0, ...styles.lastBar }
              : { bottom: -4, backgroundColor: 'rgba(249,239,232,0.20)' },
          ]}
        >
          {last ? <FadingBar /> : null}
        </View>
        <View
          style={[
            styles.circle,
            {
              backgroundColor: last
                ? paywallColors.peach
                : 'rgba(249,239,232,0.80)',
            },
          ]}
        >
          <LineIcon paths={icons[icon]} size={19} color={paywallColors.ink} />
        </View>
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowBody}>{body}</Text>
      </View>
    </View>
  );
}

/**
 * PW 1: how the free trial works, from today through the reminder to the day
 * billing starts. The caller starts the trial and handles Restore.
 */
export function TrialExplainerScreen({
  onStart,
  onRestore,
  now = Date.now,
}: {
  onStart: () => void;
  onRestore: () => void;
  now?: () => number;
}) {
  const steps: Step[] = [
    {
      icon: 'lock',
      title: 'Today',
      body: 'Unlock unlimited access to all the app’s features.',
    },
    {
      icon: 'bell',
      title: `In ${reminderDay} days · Reminder`,
      body: 'We’ll send you a reminder that your trial is ending soon.',
    },
    {
      icon: 'crown',
      title: `In ${trialDays} days · Billing starts`,
      body: `You’ll be charged on ${billingDateLabel(now())} unless you cancel anytime before.`,
      last: true,
    },
  ];
  return (
    <PaywallScreen
      testID="paywall-trial-explainer"
      footer={
        <TrialFooter
          checkColor={paywallColors.text}
          onRestore={onRestore}
          button={
            <PaywallButton
              label="Try for $0.00"
              onPress={onStart}
              labelStyle={displayButtonLabel}
              trailing={
                <LineIcon
                  paths={icons.arrow}
                  size={24}
                  color={paywallColors.ink}
                />
              }
            />
          }
        />
      }
    >
      <Text accessibilityRole="header" style={styles.title}>
        {'How your\nfree trial works'}
      </Text>
      <View style={styles.timeline}>
        {steps.map((step) => (
          <TimelineRow key={step.icon} {...step} />
        ))}
      </View>
    </PaywallScreen>
  );
}

const styles = StyleSheet.create({
  title: {
    marginTop: 45,
    textAlign: 'center',
    color: paywallColors.text,
    fontFamily: fontFamilies.display,
    fontSize: 29,
    lineHeight: 35,
  },
  timeline: { marginTop: 24, paddingHorizontal: 24 },
  row: { flexDirection: 'row', gap: 18 },
  rail: { width: 34, alignItems: 'center' },
  bar: { position: 'absolute', top: 30, width: 12 },
  lastBar: {
    borderBottomLeftRadius: 6,
    borderBottomRightRadius: 6,
    overflow: 'hidden',
  },
  circle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The board's 86pt rows (118pt for the last) set the pitch; the small bottom
  // padding only keeps rows apart when large text outgrows them.
  rowText: { flex: 1, paddingTop: 7, paddingBottom: 6 },
  rowTitle: {
    color: paywallColors.text,
    fontFamily: fontFamilies.medium,
    fontSize: 19,
    lineHeight: 23,
  },
  rowBody: {
    marginTop: 6,
    color: paywallColors.muted,
    fontFamily: fontFamilies.regular,
    fontSize: 15.5,
    lineHeight: 22,
  },
});
