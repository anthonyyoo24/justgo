import {
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
} from 'react-native';
import { ModalScrim } from '../../../../components/modals/ModalScrim';
import { caretStyle } from '../../../../platform/caret/caret';
import { useReduceMotion } from '../../../../platform/motion/motion';
import type {
  ReflectionController,
  ReflectionSnapshot,
} from '../../../reflections/controller';
import { useDelayedBusy } from '../../../../lib/useDelayedBusy';
import { fontFamilies } from '../../../../theme/tokens';
import {
  useTheme,
  type AppearancePreferences,
} from '../../../../platform/appearance/appearance';
import { DayReflectionViewport } from '../useDayReflectionKeyboard';

const reflectionHint = 'What stood out to you?';
const inputMinHeight = 84;
// The border, padding and label around the writing field. The focus ring
// draws outside the box and takes no space.
const boxChrome = 1.5 * 2 + 11 + 12 + 12 + 7;

type ThemeColors = AppearancePreferences['colors'];

// Anthony asked for "Add reflection" on a rep with no saved writing and
// "Edit reflection" on one that has it, matching the row's action.
const boxLabel = (adding: boolean) =>
  adding ? 'Add reflection' : 'Edit reflection';

// The field's name starts with the box's visible label, which is hidden from
// assistive tech so it is not read twice.
export const dayReflectionFieldName = (adding: boolean) =>
  `${boxLabel(adding)}. Your day reflection`;

// The focused writing box from board D2E: a soft ring, an accent border and an
// "Add reflection" or "Edit reflection" label above the field.
function EditBox({
  colors,
  adding,
  children,
}: {
  colors: ThemeColors;
  adding: boolean;
  children: ReactNode;
}) {
  return (
    <View
      testID="day-reflection-box"
      style={[styles.ring, { borderColor: colors.groundSheet.editRing }]}
    >
      <View
        style={[
          styles.box,
          {
            borderColor: colors.groundSheet.editBorder,
            backgroundColor: colors.groundSheet.raisedFill,
          },
        ]}
      >
        <Text
          aria-hidden
          style={[styles.boxLabel, { color: colors.sectionLabel }]}
        >
          {boxLabel(adding)}
        </Text>
        {children}
      </View>
    </View>
  );
}

export function ConnectedDayReflectionEditor({
  controller,
  ...props
}: Omit<Parameters<typeof DayReflectionEditor>[0], 'state'>) {
  // Text and save/dismiss state belong to the active editor, so keystrokes do
  // not invalidate the calendar, list or unrelated attempt rows.
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return (
    <DayReflectionEditor {...props} controller={controller} state={state} />
  );
}

// An opening Add row measures this lightweight layout before mounting its native
// input. It shares the real empty form's typography and geometry.
export function DayReflectionPlaceholder({
  adding,
  text = '',
}: {
  adding: boolean;
  text?: string;
}) {
  const { colors } = useTheme();
  return (
    <View testID="reflection-editor-measurement">
      <EditBox colors={colors} adding={adding}>
        <View style={styles.input}>
          <Text
            style={[
              styles.placeholderText,
              { color: text ? colors.text : colors.mutedText },
            ]}
          >
            {text || reflectionHint}
          </Text>
        </View>
      </EditBox>
      <View style={styles.actions}>
        <View style={[styles.cancel, cancelColors(colors)]}>
          <Text style={[styles.cancelText, { color: colors.text }]}>
            Cancel
          </Text>
        </View>
        <View style={[styles.save, { backgroundColor: colors.groundBorder }]}>
          <Text style={[styles.saveText, { color: colors.mutedText }]}>
            Save reflection
          </Text>
        </View>
      </View>
    </View>
  );
}

const cancelColors = (colors: ThemeColors) => ({
  borderColor: colors.groundSheet.cancelBorder,
  backgroundColor: colors.groundSheet.controlFill,
});

export function DayReflectionEditor({
  controller,
  state,
  inputRef,
  inputReady = true,
  adding,
  onKeepEditing,
}: {
  controller: ReflectionController;
  state: ReflectionSnapshot;
  /** True when the rep has no saved writing yet. */
  adding: boolean;
  inputRef?: RefObject<TextInputInstance | null>;
  inputReady?: boolean;
  onKeepEditing: () => void;
}) {
  const { colors, keyboard } = useTheme();
  const savingVisible = useDelayedBusy(state.submitting);
  const reduceMotion = useReduceMotion();
  const viewportHeight = useContext(DayReflectionViewport);
  const [actionsHeight, setActionsHeight] = useState(56);
  // Reserve the actual action/error area and list padding. Long writing scrolls
  // inside the field instead of pushing Save and Cancel below the keyboard.
  const maxInputHeight =
    viewportHeight > 0
      ? Math.max(
          49,
          Math.min(160, viewportHeight - actionsHeight - boxChrome - 36),
        )
      : 160;
  const hasChanges = controller.hasChanges();
  // Saved → Edit already has an open panel. Measure its real input before
  // resizing, so saved writing never swaps between Text and TextInput baselines.
  const showInput =
    inputReady ||
    !!state.text ||
    hasChanges ||
    reduceMotion ||
    Platform.OS === 'web';
  const disabled =
    state.submitting || !hasChanges || (!state.text.trim() && !state.feeling);
  // Keep the reveal lightweight, including its actions and hidden dialogs.
  // An empty native editor mounts only after that reveal has finished.
  if (!showInput)
    return <DayReflectionPlaceholder adding={adding} text={state.text} />;
  return (
    <View>
      <EditBox colors={colors} adding={adding}>
        <TextInput
          ref={inputRef}
          accessibilityLabel={dayReflectionFieldName(adding)}
          testID="day-reflection-input"
          multiline
          scrollEnabled
          textAlignVertical="top"
          keyboardAppearance={keyboard}
          placeholder={reflectionHint}
          placeholderTextColor={
            Platform.OS === 'ios' ? 'transparent' : colors.mutedText
          }
          selectionColor={colors.sectionLabel}
          value={state.text}
          onChangeText={controller.setText}
          maxLength={10000}
          style={[
            styles.input,
            {
              color: colors.text,
              minHeight: Math.min(inputMinHeight, maxInputHeight),
              maxHeight: maxInputHeight,
            },
            caretStyle(colors.sectionLabel),
          ]}
        />
        {Platform.OS === 'ios' && !state.text && (
          // iOS's UILabel placeholder has a different baseline from Text.
          // Retain the preview's Text renderer; the native hint still supplies
          // input sizing/accessibility, and this overlay cannot intercept taps.
          <Text
            pointerEvents="none"
            accessible={false}
            aria-hidden
            style={[
              styles.placeholderText,
              styles.inputHint,
              { color: colors.mutedText },
            ]}
          >
            {reflectionHint}
          </Text>
        )}
      </EditBox>
      <View
        testID="day-reflection-actions"
        onLayout={({ nativeEvent }) =>
          setActionsHeight(nativeEvent.layout.height)
        }
      >
        {!!state.error && (
          <Text
            accessibilityRole="alert"
            style={[styles.error, { color: colors.errorText }]}
          >
            {state.error}
          </Text>
        )}
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Cancel reflection"
            accessibilityState={{ disabled: state.submitting }}
            disabled={state.submitting}
            onPress={controller.close}
            style={[styles.cancel, cancelColors(colors)]}
          >
            <Text style={[styles.cancelText, { color: colors.text }]}>
              Cancel
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              savingVisible ? 'Saving reflection' : 'Save reflection'
            }
            accessibilityState={{ disabled, busy: savingVisible }}
            disabled={disabled}
            hitSlop={4}
            onPress={() => void controller.submit()}
            style={[
              styles.save,
              {
                backgroundColor:
                  disabled && !state.submitting
                    ? colors.groundBorder
                    : colors.primary,
              },
            ]}
          >
            {savingVisible ? (
              <ActivityIndicator
                testID="day-reflection-spinner"
                accessible={false}
                color={colors.onPrimary}
                size="small"
              />
            ) : (
              <Text
                style={[
                  styles.saveText,
                  {
                    color:
                      disabled && !state.submitting
                        ? colors.mutedText
                        : colors.onPrimary,
                  },
                ]}
              >
                Save reflection
              </Text>
            )}
          </Pressable>
        </View>
      </View>
      <Modal
        visible={state.dismissOpen}
        transparent
        animationType="fade"
        onRequestClose={onKeepEditing}
      >
        <View style={[styles.scrim, { backgroundColor: colors.scrim }]}>
          {/* A tap outside keeps editing, unless the save is already running. */}
          <ModalScrim
            testID="leave-reflection-scrim"
            disabled={state.submitting}
            onPress={onKeepEditing}
          />
          <View
            accessibilityViewIsModal
            style={[styles.dialog, { backgroundColor: colors.dialog }]}
          >
            <Text
              accessibilityRole="header"
              style={[styles.dialogTitle, { color: colors.cardText }]}
            >
              Leave your reflection?
            </Text>
            <Text style={[styles.dialogText, { color: colors.cardText }]}>
              You have an unfinished reflection. Choose what to do with it.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                savingVisible ? 'Saving reflection' : 'Save Reflection'
              }
              disabled={disabled}
              accessibilityState={{
                disabled,
                busy: savingVisible,
              }}
              onPress={() => void controller.submit()}
              style={[styles.dialogAction, { borderColor: colors.cardText }]}
            >
              {savingVisible ? (
                <ActivityIndicator
                  testID="day-reflection-dismiss-spinner"
                  accessible={false}
                  color={colors.cardText}
                />
              ) : (
                <Text style={[styles.dialogText, { color: colors.cardText }]}>
                  Save Reflection
                </Text>
              )}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onKeepEditing}
              style={[styles.dialogAction, { borderColor: colors.cardText }]}
            >
              <Text style={[styles.dialogText, { color: colors.cardText }]}>
                Keep editing
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={state.submitting}
              onPress={controller.discard}
              style={[styles.dialogAction, { borderColor: colors.cardText }]}
            >
              <Text style={[styles.dialogText, { color: colors.cardText }]}>
                Discard changes
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  // Board D2E draws the ring as a 4 spread shadow, so it sits outside the box
  // and the box lines up with the saved reflection.
  ring: { borderWidth: 4, borderRadius: 20, margin: -4 },
  box: {
    borderWidth: 1.5,
    borderRadius: 16,
    // The 10 label line sits 12 down; the 12 line keeps its center.
    paddingTop: 11,
    paddingBottom: 12,
    paddingHorizontal: 14,
  },
  boxLabel: {
    fontFamily: fontFamilies.bold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  placeholderText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  inputHint: { position: 'absolute', top: 11 + 12 + 7, left: 14, right: 14 },
  input: {
    minHeight: inputMinHeight,
    width: '100%',
    marginTop: 7,
    padding: 0,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    // Boards D2E and D2EC mark focus with the box's 4 ring alone. This drops
    // the browser's own focus outline on web and does nothing on native. The
    // style must be set too: Chrome draws its `auto` focus ring at any width.
    outlineStyle: 'solid',
    outlineWidth: 0,
  },
  actions: { marginTop: 12, flexDirection: 'row', gap: 10 },
  cancel: {
    flex: 1,
    minHeight: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // The labels carry the side padding, so the pills split the row 1 : 1.4 as
  // board D2E does while large text still clears the rounded ends.
  cancelText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 14,
    lineHeight: 18,
    paddingHorizontal: 12,
  },
  save: {
    flex: 1.4,
    minHeight: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveText: {
    fontFamily: fontFamilies.bold,
    fontSize: 14,
    lineHeight: 18,
    paddingHorizontal: 12,
  },
  error: {
    marginTop: 8,
    fontFamily: fontFamilies.regular,
    fontSize: 13,
  },
  dialog: {
    marginTop: 12,
    borderRadius: 12,
    padding: 16,
    gap: 12,
  },
  scrim: { flex: 1, justifyContent: 'center', padding: 24 },
  dialogTitle: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 22,
  },
  dialogText: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  dialogAction: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 22,
  },
});
