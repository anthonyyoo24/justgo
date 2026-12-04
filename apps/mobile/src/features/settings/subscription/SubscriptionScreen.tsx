import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PaidAccess } from '../../../app-support/access/paid-access';
import type { SuperwallBilling } from '../../../app-support/billing/superwall';
import { useRuntime } from '../../../app-support/providers/AppProvider';
import { SettingsIcon } from '../../../components/settings/SettingsIcon';
import { SettingsPage } from '../../../components/settings/SettingsPage';
import {
  SettingsGroup,
  SettingsRowContent,
} from '../../../components/settings/SettingsRows';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import { useTheme } from '../../../platform/appearance/appearance';
import { openSubscriptionManagement } from '../../../platform/subscriptions/open-subscriptions';
import { showMessageToast } from '../../../platform/toast/Toast';
import { colors as tokens, fontFamilies } from '../../../theme/tokens';
import { trialNotice, type SubscriptionSummary } from './subscription-summary';
import { useStorePrice, useSubscription } from './use-subscription';

const title = 'Manage subscription';

/**
 * Board MS1 (navy) and MS1C (cream): the saved plan on one card, with a
 * free-trial notice above it, then Apple's subscription page and a restore.
 * The plan comes from the API-verified answer and the price from the App
 * Store. The monthly plan's annual offer has a place inside the card for a
 * later change.
 */
export function SubscriptionScreen() {
  const { access, superwall } = useRuntime();
  const summary = useSubscription(access);
  if (!access || !summary)
    // Nothing links here without billing. A typed link says so and offers no
    // subscription actions.
    return (
      <SettingsPage title={title}>
        <SettingsGroup>
          <SettingsRowContent
            icon="subscription"
            label="Subscriptions are off in this build"
          />
        </SettingsGroup>
      </SettingsPage>
    );
  const plan = summary.kind === 'plan' ? summary : null;
  return (
    <SettingsPage title={title}>
      <View>
        {plan?.trialDaysLeft != null && (
          <TrialNotice days={plan.trialDaysLeft} />
        )}
        <PlanCard summary={summary} billing={superwall} />
        <View style={styles.actions}>
          {plan?.renews && <CancelButton />}
          {superwall && <RestoreButton billing={superwall} access={access} />}
        </View>
      </View>
    </SettingsPage>
  );
}

function TrialNotice({ days }: { days: number }) {
  return (
    <View
      role="status"
      accessibilityLiveRegion="polite"
      accessible
      style={styles.notice}
    >
      <View style={styles.noticeIcon}>
        <SettingsIcon name="bell" color={tokens.ink} size={20} />
      </View>
      <Text maxFontSizeMultiplier={2} style={styles.noticeText}>
        {trialNotice(days)}
      </Text>
    </View>
  );
}

const headline = (summary: SubscriptionSummary) => {
  switch (summary.kind) {
    case 'plan':
      return summary.name;
    case 'free':
      return 'Free during the beta';
    case 'none':
      return 'No subscription';
    case 'checking':
    case 'unavailable':
      return 'Checking…';
  }
};

function PlanCard({
  summary,
  billing,
}: {
  summary: SubscriptionSummary;
  billing: SuperwallBilling | null;
}) {
  const { colors } = useTheme();
  const roles = colors.settings;
  const plan = summary.kind === 'plan' ? summary : null;
  const storePrice = useStorePrice(billing, plan?.productId ?? null);
  const price =
    plan?.period && storePrice ? `${storePrice} a ${plan.period}` : null;
  const name = headline(summary);
  return (
    <View
      testID="subscription-plan-card"
      accessible
      accessibilityLabel={['Current plan', name, price, plan?.date]
        .filter(Boolean)
        .join(', ')}
      style={[
        styles.card,
        {
          backgroundColor: roles.card,
          borderColor: roles.cardBorder,
          boxShadow: roles.cardShadow,
        },
      ]}
    >
      <Text
        maxFontSizeMultiplier={2}
        style={[styles.eyebrow, { color: roles.sectionLabel }]}
      >
        CURRENT PLAN
      </Text>
      <Text maxFontSizeMultiplier={2} style={styles.planName}>
        {name}
      </Text>
      {price && (
        <Text maxFontSizeMultiplier={2} style={styles.price}>
          {price}
        </Text>
      )}
      {plan && (
        <View style={[styles.dateLine, { borderTopColor: roles.divider }]}>
          <SettingsIcon name="calendar" color={roles.subtitle} size={16} />
          <Text
            maxFontSizeMultiplier={2}
            style={[styles.date, { color: roles.subtitle }]}
          >
            {plan.date}
          </Text>
        </View>
      )}
    </View>
  );
}

/** Runs one press at a time and keeps its busy state only while mounted. */
function useOnePress(run: () => Promise<void>) {
  const running = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const press = async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await run();
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { busy, press, mounted };
}

function CancelButton() {
  const { colors } = useTheme();
  const { busy, press, mounted } = useOnePress(async () => {
    try {
      // Apple owns cancelling. Its page shows the plan and the Cancel button.
      await openSubscriptionManagement();
    } catch {
      // StoreKit's reason stays private, and nothing implies a cancellation.
      if (mounted.current)
        showMessageToast(
          'activity',
          'Couldn’t open subscription settings. Please try again.',
        );
    }
  });
  return (
    <TextButton
      label="Cancel subscription"
      hint="Opens Apple's subscription settings"
      color={colors.settings.cancelLink}
      busy={busy}
      onPress={() => {
        // press() owns presentation failures and restores the button.
        void press();
      }}
    />
  );
}

function RestoreButton({
  billing,
  access,
}: {
  billing: SuperwallBilling;
  access: PaidAccess;
}) {
  const { colors } = useTheme();
  const { busy, press, mounted } = useOnePress(async () => {
    const restored = await billing.restore();
    // The API decides access. A restore only asks it again.
    await access.recheck();
    if (!mounted.current) return;
    showMessageToast(
      'activity',
      !restored
        ? 'Couldn’t restore purchases. Please try again.'
        : access.hasAccess()
          ? 'Purchases restored.'
          : 'No active subscription found.',
    );
  });
  return (
    <TextButton
      label="Restore Purchases"
      color={colors.text}
      busy={busy}
      onPress={() => {
        // restore() and recheck() never reject.
        void press();
      }}
    />
  );
}

function TextButton({
  label,
  hint,
  color,
  busy,
  onPress,
}: {
  label: string;
  hint?: string;
  color: string;
  busy: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        styles.textButton,
        (pressed || busy) && styles.pressed,
      ]}
    >
      <Text
        maxFontSizeMultiplier={2}
        style={[styles.textButtonLabel, { color }]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginBottom: 14,
    borderRadius: 18,
    backgroundColor: tokens.peach,
  },
  noticeIcon: { marginTop: 1 },
  noticeText: {
    flex: 1,
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    lineHeight: 19.6,
    color: tokens.ink,
  },
  card: {
    borderRadius: 22,
    borderWidth: 1.5,
    paddingTop: 18,
    paddingHorizontal: 18,
    paddingBottom: 16,
  },
  eyebrow: {
    fontFamily: fontFamilies.bold,
    fontSize: 10.5,
    lineHeight: 10.5,
    letterSpacing: 1.7,
  },
  planName: {
    marginTop: 10,
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 28,
    lineHeight: 30.8,
    color: tokens.ink,
  },
  price: {
    marginTop: 6,
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 19.5,
    color: tokens.ink,
  },
  dateLine: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  date: {
    flexShrink: 1,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 18.2,
  },
  actions: { marginTop: 14, alignItems: 'center' },
  textButton: {
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  textButtonLabel: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 15,
    textAlign: 'center',
  },
  pressed: { opacity: 0.6 },
});
