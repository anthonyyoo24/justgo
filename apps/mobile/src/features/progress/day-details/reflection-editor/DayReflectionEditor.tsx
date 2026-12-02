import {
  useContext,
  useState,
  useSyncExternalStore,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  type TextInputInstance,
  View,
  type ViewInstance,
} from 'react-native';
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
import {
  DayReflectionViewport,
  DayReflectionWritingStart,
} from '../useDayReflectionKeyboard';
import { feelingChoices, type FeelingCode } from '@justgo/contracts';
import { FeelingFace } from '../../../reflections/FeelingFace';
import { useHapticFeedback } from '../../../../platform/haptics/haptics';
import { LeaveReflectionDialog } from './LeaveReflectionDialog';

const reflectionHint = 'What stood out to you?';
const inputMinHeight = 84;
// Board AF2 puts the five faces above the writing label: a 10 label line 12
// down, 12 more to 38 faces, 14 to a divider and 12 to the writing label.
const faceSize = 38;
const feelingSection = 1 + 10 + 12 + faceSize + 14 + 1 + 12;
// Board AF2 sets the writing label on a 10 line too, 8 above the field.
const writingLabel = 10 + 1 + 7;
// The border, padding, faces and label around the writing field. The focus
// ring draws outside the box and takes no space.
const boxChrome = 1.5 * 2 + 11 + feelingSection + writingLabel + 12;

type ThemeColors = AppearancePreferences['colors'];

// Anthony asked for "Add reflection" on a rep with no saved writing and
// "Edit reflection" on one that has it, matching the row's action.
const boxLabel = (adding: boolean) =>
  adding ? 'Add reflection' : 'Edit reflection';

// The field's name starts with the box's visible label, which is hidden from
// assistive tech so it is not read twice.
export const dayReflectionFieldName = (adding: boolean) =>
  `${boxLabel(adding)}. Your day reflection`;

// Board AF2: the feeling can be added or changed whenever the writing is, so
// the faces sit at the top of the box. Tapping the chosen face clears it.
function FeelingRow({
  colors,
  feeling,
  onChange,
  disabled = false,
}: {
  colors: ThemeColors;
  feeling: FeelingCode | null;
  /** Left out by the measuring placeholder, which draws the same row inert. */
  onChange?: ((feeling: FeelingCode | null) => void) | undefined;
  disabled?: boolean | undefined;
}) {
  return (
    <View testID="day-feeling-section">
      <Text
        aria-hidden
        style={[
          styles.boxLabel,
          styles.feelingLabel,
          { color: colors.sectionLabel },
        ]}
      >
        How did it feel?
      </Text>
      <View
        accessibilityRole={onChange ? 'radiogroup' : undefined}
        accessibilityLabel={onChange ? 'How did it feel?' : undefined}
        accessible={onChange ? undefined : false}
        style={styles.faces}
        testID="day-feeling-choices"
      >
        {feelingChoices.map((option) => {
          const selected = feeling === option.code;
          const face = (
            <View style={feeling !== null && !selected && styles.faded}>
              <FeelingFace
                feeling={option.code}
                selected={selected}
                glow={false}
                size={faceSize}
                faceSize={(faceSize * 36) / 52}
              />
            </View>
          );
          return onChange ? (
            <Pressable
              key={option.code}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityHint={
                selected ? 'Tap again to clear this feeling' : undefined
              }
              accessibilityState={{ checked: selected, disabled }}
              aria-checked={selected}
              disabled={disabled}
              hitSlop={6}
              onPress={() => onChange(selected ? null : option.code)}
              testID={`day-feeling-${option.code}`}
            >
              {face}
            </Pressable>
          ) : (
            <View key={option.code}>{face}</View>
          );
        })}
      </View>
      <View
        style={[styles.divider, { backgroundColor: colors.groundBorder }]}
      />
    </View>
  );
}

// The focused writing box from board D2E: a soft ring, an accent border and an
// "Add reflection" or "Edit reflection" label above the field.
function EditBox({
  colors,
  adding,
  feeling,
  onFeelingChange,
  feelingDisabled,
  writingRef,
  children,
}: {
  colors: ThemeColors;
  adding: boolean;
  feeling: FeelingCode | null;
  onFeelingChange?: ((feeling: FeelingCode | null) => void) | undefined;
  feelingDisabled?: boolean | undefined;
  /** The live editor's label, where a form too tall to show whole reveals from. */
  writingRef?: RefObject<ViewInstance | null> | null | undefined;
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
        <FeelingRow
          colors={colors}
          feeling={feeling}
          onChange={onFeelingChange}
          disabled={feelingDisabled}
        />
        <View ref={writingRef} collapsable={false}>
          <Text
            aria-hidden
            style={[
              styles.boxLabel,
              styles.writingLabel,
              { color: colors.sectionLabel },
            ]}
          >
            {boxLabel(adding)}
          </Text>
        </View>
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
  feeling = null,
}: {
  adding: boolean;
  text?: string;
  feeling?: FeelingCode | null;
}) {
  const { colors } = useTheme();
  return (
    <View testID="reflection-editor-measurement">
      <EditBox colors={colors} adding={adding} feeling={feeling}>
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
  const writingRef = useContext(DayReflectionWritingStart);
  const feedback = useHapticFeedback();
  // A changed face ticks, as it does on the Reflection page.
  const chooseFeeling = (feeling: FeelingCode | null) => {
    const previous = controller.getSnapshot().feeling;
    controller.setFeeling(feeling);
    if (controller.getSnapshot().feeling !== previous) feedback('selection');
  };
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
    return (
      <DayReflectionPlaceholder
        adding={adding}
        text={state.text}
        feeling={state.feeling}
      />
    );
  return (
    <View>
      <EditBox
        colors={colors}
        adding={adding}
        feeling={state.feeling}
        onFeelingChange={chooseFeeling}
        feelingDisabled={state.submitting}
        writingRef={writingRef}
      >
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
      <LeaveReflectionDialog
        open={state.dismissOpen}
        submitting={state.submitting}
        savingVisible={savingVisible}
        saveDisabled={disabled}
        onSave={() => void controller.submit()}
        onKeepEditing={onKeepEditing}
        onDiscard={controller.discard}
      />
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
  // The box's 11 top padding centers a 12 line 12 down. Board AF2 sets this
  // label on a 10 line, 12 down, so the faces start 34 down as drawn.
  feelingLabel: { lineHeight: 10, marginTop: 1 },
  // Under the divider the label keeps its 10 line at the top, so the field
  // starts 18 below it as drawn.
  writingLabel: { lineHeight: 10, marginBottom: 1 },
  placeholderText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
  },
  inputHint: {
    position: 'absolute',
    top: 11 + feelingSection + writingLabel,
    left: 14,
    right: 14,
  },
  faces: {
    marginTop: 12,
    paddingHorizontal: 2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  // Board AF2 fades the faces that were not chosen.
  faded: { opacity: 0.42 },
  divider: { marginTop: 14, height: 1, marginBottom: 12 },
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
});
