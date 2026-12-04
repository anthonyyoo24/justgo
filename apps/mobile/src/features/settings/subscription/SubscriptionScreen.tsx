import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type {
  PaidAccess,
  PurchaseVerification,
} from '../../../app-support/access/paid-access';
import type { StoreBilling } from '../../../app-support/billing/superwall';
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
import { annualOfferText } from './annual-offer';
import {
  annualProductId,
  trialNotice,
  type SubscriptionSummary,
} from './subscription-summary';
import { useStoreProducts, useSubscription } from './use-subscription';

const title = 'Manage subscription';

export const messages = {
  upgraded: 'You’re on the Annual plan.',
  upgradePending: 'Your upgrade is waiting for approval.',
  upgradeFailed: 'Couldn’t upgrade. Please try again.',
  upgradeUnconfirmed:
    'Couldn’t confirm your upgrade yet. Try Restore Purchases in a moment.',
  restored: 'Purchases restored.',
  nothingToRestore: 'No active subscription found.',
  restoreFailed: 'Couldn’t restore purchases. Please try again.',
  otherAccount: 'This subscription belongs to another JustGO account.',
  manageFailed: 'Couldn’t open subscription settings. Please try again.',
} as const;

/**
 * Board MS1 (navy) and MS1C (cream): the saved plan on one card, with a
 * free-trial notice above it, then Apple's subscription page and a restore.
 * The plan comes from the API-verified answer and the price from the App
 * Store. A monthly plan offers Annual inside the card.
 */
export function SubscriptionScreen() {
  const { access, superwall } = useRuntime();
  const summary = useSubscription(access);
  // The screen owns the upgrade, since a verified one replaces the offer.
  const upgrade = useUpgrade(superwall, access);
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
        <PlanCard summary={summary} billing={superwall} upgrade={upgrade} />
        <View style={styles.actions}>
          {plan?.renews && <CancelButton access={access} />}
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
  upgrade,
}: {
  summary: SubscriptionSummary;
  billing: StoreBilling | null;
  upgrade: OnePress;
}) {
  const { colors } = useTheme();
  const roles = colors.settings;
  const plan = summary.kind === 'plan' ? summary : null;
  const offersAnnual = !!plan && plan.period === 'month' && plan.active;
  const products = useStoreProducts(
    billing,
    !plan
      ? []
      : offersAnnual
        ? [plan.productId, annualProductId]
        : [plan.productId],
  );
  const storePrice = products.find(
    (product) => product.productId === plan?.productId,
  )?.price;
  const annual = offersAnnual
    ? products.find((product) => product.productId === annualProductId)
    : undefined;
  const price =
    plan?.period && storePrice ? `${storePrice} a ${plan.period}` : null;
  const name = headline(summary);
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: roles.card,
          borderColor: roles.cardBorder,
          boxShadow: roles.cardShadow,
        },
      ]}
    >
      {/* One stop for the plan. The offer's button stays its own stop, since an accessible parent hides its children from VoiceOver. */}
      <View
        testID="subscription-plan-card"
        accessible
        accessibilityLabel={['Current plan', name, price, plan?.date]
          .filter(Boolean)
          .join(', ')}
      >
        <Text
          maxFontSizeMultiplier={2}
          style={[styles.eyebrow, { color: roles.planEyebrow }]}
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
      {annual && (
        <AnnualOffer
          text={annualOfferText(
            annual,
            products.find((product) => product.productId === plan?.productId),
          )}
          upgrade={upgrade}
        />
      )}
    </View>
  );
}

// A finished upgrade or restore shows the saved check, and the rest the alert.
const notify = (message: string) =>
  showMessageToast(
    'activity',
    message,
    message === messages.upgraded || message === messages.restored
      ? 'saved'
      : 'alert',
  );

const upgradeMessage = (verification: PurchaseVerification) => {
  switch (verification) {
    case 'verified':
      return messages.upgraded;
    case 'conflict':
      return messages.otherAccount;
    case 'unpaid':
    case 'refused':
    case 'failed':
      return messages.upgradeUnconfirmed;
  }
};

/**
 * Buys Annual. StoreKit's own sheet confirms the purchase, and only the API's
 * verification moves the card to Annual.
 */
function useUpgrade(billing: StoreBilling | null, access: PaidAccess | null) {
  return useOnePress(async (mounted) => {
    if (!billing || !access) return;
    const outcome = await billing.purchase(annualProductId);
    let message: string | null;
    switch (outcome.kind) {
      case 'purchased':
        // Verify even if the screen closed, since Apple has charged.
        message = outcome.transactionId
          ? upgradeMessage(await access.verifyPurchase(outcome.transactionId))
          : messages.upgradeUnconfirmed;
        break;
      case 'pending':
        // Ask to Buy or a bank check. The App Store finishes it later.
        message = messages.upgradePending;
        break;
      case 'cancelled':
        // The customer closed Apple's sheet, which says enough.
        message = null;
        break;
      case 'failed':
        message = messages.upgradeFailed;
        break;
    }
    if (message && mounted.current) notify(message);
  });
}

/** Board MS1's Switch to Annual box. */
function AnnualOffer({ text, upgrade }: { text: string; upgrade: OnePress }) {
  const { busy, press } = upgrade;
  return (
    <View testID="subscription-annual-offer" style={styles.offer}>
      <Text maxFontSizeMultiplier={2} style={styles.offerTitle}>
        Switch to Annual
      </Text>
      <Text maxFontSizeMultiplier={2} style={styles.offerText}>
        {text}
      </Text>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens Apple's purchase sheet"
        accessibilityState={{ busy, disabled: busy }}
        disabled={busy}
        onPress={() => {
          // press() turns every store and API failure into a message.
          void press();
        }}
        style={({ pressed }) => [
          styles.offerButton,
          (pressed || busy) && styles.pressed,
        ]}
      >
        <Text maxFontSizeMultiplier={2} style={styles.offerButtonLabel}>
          {busy ? 'Upgrading…' : 'Upgrade to Annual'}
        </Text>
      </Pressable>
    </View>
  );
}

type OnePress = ReturnType<typeof useOnePress>;

/** Runs one press at a time and keeps its busy state only while mounted. */
function useOnePress(run: (mounted: { current: boolean }) => Promise<void>) {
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
      await run(mounted);
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  return { busy, press };
}

function CancelButton({ access }: { access: PaidAccess }) {
  const { colors } = useTheme();
  const { busy, press } = useOnePress(async (mounted) => {
    try {
      // Apple owns cancelling. Its sheet shows the plan and the Cancel button.
      await openSubscriptionManagement();
    } catch {
      // StoreKit's reason stays private, and nothing implies a cancellation.
      if (mounted.current) showMessageToast('activity', messages.manageFailed);
      return;
    }
    // The sheet has closed. Only the API says whether renewal stopped.
    await access.recheck();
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

const restoreMessage = (verification: PurchaseVerification) => {
  switch (verification) {
    case 'verified':
      return messages.restored;
    case 'unpaid':
      return messages.nothingToRestore;
    case 'conflict':
      return messages.otherAccount;
    case 'refused':
    case 'failed':
      return messages.restoreFailed;
  }
};

function RestoreButton({
  billing,
  access,
}: {
  billing: StoreBilling;
  access: PaidAccess;
}) {
  const { colors } = useTheme();
  const { busy, press } = useOnePress(async (mounted) => {
    const outcome = await billing.restore();
    // The API decides access. A restore only names a transaction for it.
    const message =
      outcome.kind === 'failed'
        ? messages.restoreFailed
        : outcome.transactionId
          ? restoreMessage(await access.verifyPurchase(outcome.transactionId))
          : messages.nothingToRestore;
    if (mounted.current) notify(message);
  });
  return (
    <TextButton
      label="Restore Purchases"
      color={colors.text}
      busy={busy}
      onPress={() => {
        // restore() and verifyPurchase() never reject.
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
  offer: {
    marginTop: 16,
    padding: 14,
    borderRadius: 16,
    backgroundColor: tokens.peach,
  },
  offerTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 15,
    lineHeight: 18.75,
    color: tokens.ink,
  },
  offerText: {
    marginTop: 4,
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 18.2,
    color: tokens.ink,
  },
  offerButton: {
    marginTop: 12,
    minHeight: 48,
    borderRadius: 999,
    backgroundColor: tokens.ink,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  offerButtonLabel: {
    fontFamily: fontFamilies.bold,
    fontSize: 15,
    lineHeight: 15,
    color: tokens.cream,
    textAlign: 'center',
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
