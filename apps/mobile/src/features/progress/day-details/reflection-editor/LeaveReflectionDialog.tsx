import { useRef } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type ViewInstance,
} from 'react-native';
import { ModalScrim } from '../../../../components/modals/ModalScrim';
import { SheetMaterial } from '../../../../components/sheets/SheetMaterial';
import { ScaledText as Text } from '../../../../components/typography/ScaledText';
import { useTheme } from '../../../../platform/appearance/appearance';
import { useModalIsolation } from '../../../../platform/modals/useModalIsolation';
import { fontFamilies, layout, radii, spacing } from '../../../../theme/tokens';

const title = 'Leave your reflection?';
const cardRadius = 26;

type LeaveReflectionProps = {
  open: boolean;
  /** A save is running: nothing but its spinner answers until it ends. */
  submitting: boolean;
  savingVisible: boolean;
  saveDisabled: boolean;
  onSave: () => void;
  onKeepEditing: () => void;
  onDiscard: () => void;
};

/**
 * Boards LR1 and LR1N: a centered card in the Day sheet's own material, navy
 * in the navy theme and cream in the cream one, so leaving the editor never
 * flashes a white card. Save is the one filled button.
 */
export function LeaveReflectionDialog(props: LeaveReflectionProps) {
  const { colors } = useTheme();
  return (
    <Modal
      visible={props.open}
      transparent
      presentationStyle="overFullScreen"
      animationType="fade"
      onRequestClose={props.onKeepEditing}
    >
      <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
        {/* A tap outside keeps editing, unless the save is already running. */}
        <ModalScrim
          testID="leave-reflection-scrim"
          disabled={props.submitting}
          onPress={props.onKeepEditing}
        />
        <LeaveReflectionCard {...props} />
      </View>
    </Modal>
  );
}

function LeaveReflectionCard({
  submitting,
  savingVisible,
  saveDisabled,
  onSave,
  onKeepEditing,
  onDiscard,
}: LeaveReflectionProps) {
  const surface = useRef<ViewInstance>(null);
  const { colors } = useTheme();
  // The card wears the Day sheet's fill, glow and edge beneath it, with the
  // shared sheet's title and subtitle colors.
  const ground = colors.groundSheet;
  const sheet = colors.bottomSheet;
  const dialog = colors.sheetDialog;
  useModalIsolation(surface);
  return (
    <View
      ref={surface}
      testID="leave-reflection-dialog"
      role="alertdialog"
      aria-modal
      accessibilityLabel={title}
      accessibilityViewIsModal
      onAccessibilityEscape={() => {
        if (!submitting) onKeepEditing();
      }}
      style={[
        styles.card,
        {
          borderColor: ground.edge,
          borderWidth: ground.edgeWidth,
          boxShadow: dialog.shadow,
        },
      ]}
    >
      <SheetMaterial
        testID="leave-reflection"
        fill={ground.fill}
        glow={ground.glow}
        radius={cardRadius}
      />
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: sheet.title }]}
      >
        {title}
      </Text>
      <Text style={[styles.message, { color: sheet.subtitle }]}>
        Your changes to this reflection aren’t saved yet.
      </Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            savingVisible ? 'Saving reflection' : 'Save Reflection'
          }
          accessibilityState={{ disabled: saveDisabled, busy: savingVisible }}
          disabled={saveDisabled}
          onPress={onSave}
          style={({ pressed }) => [
            styles.action,
            { backgroundColor: colors.primary },
            pressed && styles.pressed,
          ]}
        >
          {savingVisible ? (
            <ActivityIndicator
              testID="day-reflection-dismiss-spinner"
              accessible={false}
              color={colors.onPrimary}
            />
          ) : (
            <Text
              maxFontSizeMultiplier={2}
              style={[styles.actionLabel, { color: colors.onPrimary }]}
            >
              Save Reflection
            </Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onKeepEditing}
          style={({ pressed }) => [
            styles.action,
            styles.outlined,
            { borderColor: dialog.outline },
            pressed && styles.pressed,
          ]}
        >
          <Text
            maxFontSizeMultiplier={2}
            style={[styles.actionLabel, { color: sheet.title }]}
          >
            Keep editing
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: submitting }}
          disabled={submitting}
          onPress={onDiscard}
          style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}
        >
          <Text
            maxFontSizeMultiplier={2}
            style={[styles.actionLabel, { color: dialog.danger }]}
          >
            Discard changes
          </Text>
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
    // The short card stays centered, well clear of the safe areas.
    paddingVertical: spacing.xl,
  },
  // Boards LR1 and LR1N pad the card 24, 22 and 20, like U1D.
  card: {
    width: '100%',
    maxWidth: 330,
    borderRadius: cardRadius,
    overflow: 'hidden',
    paddingTop: spacing.xl,
    paddingHorizontal: 22,
    paddingBottom: 20,
  },
  // The boards set the title at 23/1.2 and the message at 14/1.45, 10 below.
  title: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 23,
    lineHeight: 27.6,
  },
  message: {
    marginTop: 10,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 20.3,
  },
  // Three stacked buttons, 10 apart, 20 below the message.
  actions: { marginTop: 20, gap: 10 },
  action: {
    minHeight: layout.buttonHeight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderRadius: radii.pill,
  },
  outlined: { borderWidth: 1.5 },
  // Discard is quiet text on a 40 row.
  quiet: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  actionLabel: {
    fontFamily: fontFamilies.bold,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  pressed: { opacity: 0.85 },
});
