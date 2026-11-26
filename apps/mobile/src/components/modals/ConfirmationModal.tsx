import { useRef } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScaledText as Text } from '../typography/ScaledText';
import { ModalScrim } from './ModalScrim';
import { useModalIsolation } from '../../platform/modals/useModalIsolation';
import { useTheme } from '../../platform/appearance/appearance';
import { useHapticFeedback } from '../../platform/haptics/haptics';
import { fontFamilies, layout, radii, spacing } from '../../theme/tokens';

type ConfirmationProps = {
  title: string;
  message: string | readonly string[];
  confirmLabel: string;
  progressLabel: string;
  busy: boolean;
  error: string | null;
  disabled: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  destructive?: boolean;
};

export function ConfirmationModal(props: ConfirmationProps) {
  // Read the existing window's insets before presenting the native modal.
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  // Back, Escape and a tap outside the dialog all do what Cancel does.
  const cancel = () => {
    if (!props.busy) props.onCancel();
  };
  return (
    <Modal
      transparent
      visible
      presentationStyle="overFullScreen"
      animationType="none"
      onRequestClose={cancel}
    >
      <View
        style={[
          styles.scrim,
          {
            backgroundColor: colors.scrim,
            paddingTop: Math.max(spacing.xl, insets.top),
            paddingBottom: Math.max(spacing.xl, insets.bottom),
          },
        ]}
      >
        <ModalScrim
          testID="confirmation-scrim"
          disabled={props.busy}
          onPress={cancel}
        />
        <ConfirmationContent {...props} />
      </View>
    </Modal>
  );
}

function ConfirmationContent({
  busy,
  error,
  title,
  message,
  confirmLabel,
  progressLabel,
  disabled,
  onCancel,
  onConfirm,
  destructive = false,
}: ConfirmationProps) {
  const surface = useRef<ViewInstance>(null);
  const stacked = useWindowDimensions().fontScale > 1.3;
  const { colors } = useTheme();
  const feedback = useHapticFeedback();
  useModalIsolation(surface);
  const confirm = destructive
    ? { fill: colors.danger, label: colors.dialog }
    : { fill: colors.primary, label: colors.onPrimary };
  return (
    <View
      ref={surface}
      role="alertdialog"
      aria-modal
      accessibilityLabel={title}
      accessibilityViewIsModal
      onAccessibilityEscape={() => {
        if (!busy) onCancel();
      }}
      style={[
        styles.dialog,
        { backgroundColor: colors.dialog, boxShadow: colors.dialogShadow },
      ]}
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.copy}>
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.cardText }]}
        >
          {title}
        </Text>
        {[message].flat().map((paragraph) => (
          <Text
            key={paragraph}
            style={[styles.message, { color: colors.dialogMessage }]}
          >
            {paragraph}
          </Text>
        ))}
        {error && (
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="assertive"
            style={[styles.message, { color: colors.danger }]}
          >
            {error}
          </Text>
        )}
      </ScrollView>
      <View style={[styles.actions, stacked && styles.stackedActions]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={onCancel}
          style={({ pressed }) => [
            styles.action,
            { borderColor: colors.dialogBorder },
            stacked && styles.stackedAction,
            pressed && styles.pressed,
          ]}
        >
          <Text
            maxFontSizeMultiplier={2}
            style={[styles.actionLabel, { color: colors.cardText }]}
          >
            Cancel
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={confirmLabel}
          accessibilityState={{ disabled: busy || disabled, busy }}
          aria-busy={busy}
          disabled={busy || disabled}
          onPress={() => {
            // Only the last step of a destructive action warns, never Cancel.
            if (destructive) feedback('warning');
            onConfirm();
          }}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: confirm.fill, borderColor: confirm.fill },
            stacked && styles.stackedAction,
            pressed && styles.pressed,
          ]}
        >
          {busy ? (
            <ActivityIndicator
              color={confirm.label}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={progressLabel}
            />
          ) : (
            <Text
              maxFontSizeMultiplier={2}
              style={[styles.actionLabel, { color: confirm.label }]}
            >
              {confirmLabel}
            </Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  dialog: {
    width: '100%',
    maxWidth: 330,
    maxHeight: '100%',
    borderRadius: 26,
    overflow: 'hidden',
    paddingBottom: 20,
  },
  scroll: { flexShrink: 1 },
  // Boards U1D and U1DC pad the card 24, 22 and 20 and space it by 10.
  copy: {
    paddingHorizontal: 22,
    paddingTop: spacing.xl,
    gap: 10,
  },
  // The boards set the title at 23/1.2 and the message at 14/1.45.
  title: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 23,
    lineHeight: 27.6,
  },
  message: {
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 20.3,
  },
  actions: {
    flexDirection: 'row',
    flexShrink: 0,
    gap: 10,
    paddingHorizontal: 22,
    paddingTop: 20,
  },
  stackedActions: { flexDirection: 'column' },
  action: {
    flex: 1,
    minHeight: layout.buttonHeight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1.5,
  },
  stackedAction: { flex: 0, width: '100%' },
  actionLabel: {
    fontFamily: fontFamilies.bold,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
    flexShrink: 1,
  },
  pressed: { opacity: 0.85 },
});
