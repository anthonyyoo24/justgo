import { useRef, useState } from 'react';
import { Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import type { CreateAttempt } from '@justgo/contracts';
import { PrimaryButton } from '../../components/PrimaryButton';
import { BottomSheet } from '../../components/sheets/BottomSheet';
import { VenueChips } from '../../components/sheets/VenueChips';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useActivityState } from '../../app-support/providers/AppProvider';
import { lastVenue } from '../../data/activity/progress/progress';
import { useDelayedBusy } from '../../lib/useDelayedBusy';
import { useTheme } from '../../platform/appearance/appearance';
import { caretStyle } from '../../platform/caret/caret';
import { fontFamilies } from '../../theme/tokens';
import {
  approachAttempt,
  approachWordsMaxLength,
  checkApproach,
  saveApproach,
  type ApproachDraft,
} from './log-approach';

const missingVenue = 'Pick where you did it';
const missingWords = 'Write how you opened';
const saveFailed = 'This approach could not be saved. Try Log it again.';

/**
 * Board Flow-O2-Sheet-phso (navy) and phsoC (cream): log an approach made
 * without an opener. Both answers are required, Log it stays tappable and
 * names what is missing, and a saved approach closes the sheet and opens
 * Success, then the streak and Reflection, as an accepted opener does.
 */
export function LogApproachSheet({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { repository, state } = useActivityState();
  const { colors, keyboard } = useTheme();
  const [draft, setDraft] = useState<ApproachDraft>(() => ({
    venue: state ? lastVenue(state) : null,
    words: '',
  }));
  const [checked, setChecked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const busyVisible = useDelayedBusy(saving);
  // After the first save starts its input stays fixed, so a retry saves the
  // same approach instead of adding a second one.
  const [pending, setPending] = useState<CreateAttempt | null>(null);
  const inFlight = useRef(false);
  const saved = useRef<string | null>(null);
  const check = checkApproach(draft);
  const missing = checked && !check.ok ? check.missing : null;
  const locked = pending !== null;

  const logIt = async (close: () => void) => {
    if (inFlight.current) return;
    setChecked(true);
    const input = pending ?? (check.ok ? approachAttempt(check) : null);
    if (!input) return;
    inFlight.current = true;
    setPending(input);
    Keyboard.dismiss();
    setSaving(true);
    setFailed(false);
    try {
      if (!repository) throw new Error('NO_JOURNAL');
      saved.current = (await saveApproach(repository, input)).id;
      close();
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      testID="log-approach-sheet"
      title="Log an approach"
      subtitle="Did one on your own? It counts toward your streak."
      onClose={() => {
        onClose();
        if (saved.current)
          router.push({
            pathname: '/success',
            params: { attemptId: saved.current },
          });
      }}
    >
      {({ close }) => (
        <>
          <View style={styles.where}>
            <Text
              accessibilityRole="header"
              style={[styles.heading, { color: colors.bottomSheet.title }]}
            >
              Where?
            </Text>
            <View style={styles.chips}>
              <VenueChips
                label="Where?"
                size="small"
                selected={draft.venue}
                onSelect={(venue) => {
                  if (!locked) setDraft((prior) => ({ ...prior, venue }));
                }}
                testID="log-approach-venue"
              />
            </View>
            <Notice
              message={missing?.venue ? missingVenue : null}
              space={styles.whereNotice}
              testID="log-approach-venue-error"
            />
          </View>
          <Text
            accessibilityRole="header"
            style={[styles.heading, { color: colors.bottomSheet.title }]}
          >
            How did you open?
          </Text>
          <TextInput
            testID="log-approach-words"
            accessibilityLabel="How did you open?"
            placeholder="Asked for a coffee recommendation"
            placeholderTextColor={colors.sheetField.placeholder}
            selectionColor={colors.sectionLabel}
            keyboardAppearance={keyboard}
            multiline
            // A web textarea defaults to two rows. One row keeps the board's
            // 52 point field. Native sizes a multiline field to its text.
            rows={Platform.OS === 'web' ? 1 : undefined}
            submitBehavior="blurAndSubmit"
            returnKeyType="done"
            maxLength={approachWordsMaxLength}
            editable={!locked}
            value={draft.words}
            onChangeText={(words) => setDraft((prior) => ({ ...prior, words }))}
            style={[
              styles.field,
              {
                backgroundColor: colors.sheetField.fill,
                borderColor: colors.sheetField.border,
                color: colors.sheetField.text,
              },
              caretStyle(colors.sectionLabel),
            ]}
          />
          <Notice
            message={missing?.words ? missingWords : failed ? saveFailed : null}
            space={styles.wordsNotice}
            testID="log-approach-words-error"
          />
          <PrimaryButton
            label="Log it"
            busy={busyVisible}
            onPress={() => void logIt(close)}
          />
        </>
      )}
    </BottomSheet>
  );
}

/**
 * The small red line under a section. Its space is always kept, so the
 * sheet does not move when the line appears.
 */
function Notice({
  message,
  space,
  testID,
}: {
  message: string | null;
  space: object;
  testID: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={space}>
      <Text
        testID={testID}
        role={message ? 'alert' : undefined}
        aria-hidden={!message}
        aria-live="polite"
        style={[
          styles.notice,
          { color: colors.errorText, opacity: message ? 1 : 0 },
        ]}
      >
        {/* A space keeps the line's height while it is empty. */}
        {message ?? ' '}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // The board's gaps: 22 above Where?, 30 above How did you open?, 26 above
  // Log it. Each notice lives inside the gap below its section.
  where: { marginTop: 22 },
  heading: {
    fontFamily: fontFamilies.display,
    fontSize: 17,
    lineHeight: 20.4,
    fontWeight: '700',
  },
  chips: { marginTop: 12 },
  whereNotice: { minHeight: 30, paddingTop: 6 },
  wordsNotice: { minHeight: 26, paddingTop: 6 },
  notice: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 16,
  },
  field: {
    marginTop: 12,
    minHeight: 52,
    borderRadius: 16,
    borderWidth: 1.5,
    paddingTop: 14,
    paddingBottom: 14,
    paddingHorizontal: 16,
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 21,
    textAlignVertical: 'top',
  },
});
