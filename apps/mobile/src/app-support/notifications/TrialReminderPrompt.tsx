import { useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { BottomSheet } from '../../components/sheets/BottomSheet';
import { PrimaryButton } from '../../components/PrimaryButton';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies, layout } from '../../theme/tokens';
import { useRuntime } from '../providers/AppProvider';
import { useTrialReminder } from './useTrialReminder';

export const trialReminderCopy = {
  title: 'Get a reminder?',
  message:
    'We’ll remind you 2 days before your trial ends, so you can cancel in Settings if JustGO isn’t for you.',
  allow: 'Remind me',
  decline: 'Not now',
} as const;

/**
 * Explains the trial reminder once, while an annual trial is active and iOS
 * has not asked yet. "Remind me" closes the sheet and then shows the iOS
 * prompt. "Not now", a scrim tap or a drag down ends the question for good.
 */
export function TrialReminderPrompt() {
  const reminder = useTrialReminder();
  // Once answered, the sheet stays closed while the answer is saved.
  const [phase, setPhase] = useState<'waiting' | 'open' | 'answered'>(
    'waiting',
  );
  if (reminder?.explain && phase === 'waiting') setPhase('open');
  return phase === 'open' ? (
    <TrialReminderSheet onDone={() => setPhase('answered')} />
  ) : null;
}

function TrialReminderSheet({ onDone }: { onDone: () => void }) {
  const { trialReminder } = useRuntime();
  const { colors } = useTheme();
  const allow = useRef(false);
  return (
    <BottomSheet
      testID="trial-reminder-sheet"
      title={trialReminderCopy.title}
      subtitle={trialReminderCopy.message}
      onClose={() => {
        // The iOS prompt waits until the sheet has left the screen.
        void (allow.current
          ? trialReminder?.requestPermission()
          : trialReminder?.dismiss());
        onDone();
      }}
    >
      {({ close }) => (
        <View style={styles.actions}>
          <PrimaryButton
            label={trialReminderCopy.allow}
            onPress={() => {
              allow.current = true;
              close();
            }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={trialReminderCopy.decline}
            onPress={close}
            style={({ pressed }) => [styles.decline, pressed && styles.pressed]}
          >
            <Text
              maxFontSizeMultiplier={2}
              style={[styles.declineLabel, { color: colors.bottomSheet.title }]}
            >
              {trialReminderCopy.decline}
            </Text>
          </Pressable>
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  actions: { marginTop: 22, gap: 6 },
  decline: {
    minHeight: layout.buttonHeight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineLabel: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
    lineHeight: 20,
    textAlign: 'center',
  },
  pressed: { opacity: 0.6 },
});
