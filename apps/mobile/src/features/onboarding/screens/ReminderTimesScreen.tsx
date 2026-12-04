import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { useModalIsolation } from '../../../platform/modals/useModalIsolation';
import { useReduceMotion } from '../../../platform/motion/motion';
import { stopPaint } from '../../../theme/stop-paint';
import { fontFamilies } from '../../../theme/tokens';
import {
  questions,
  reminderSlots,
  type ReminderSlot,
  type ReminderSlots,
  type ReminderTime,
} from '../answers';
import { ContinueButton } from '../components/ContinueButton';
import { IconChip } from '../components/IconChip';
import {
  displayFont,
  onboardingColors,
  useBoardInsets,
} from '../components/onboarding-style';
import { OnboardingScaffold } from '../components/OnboardingScaffold';
import { useOnboarding } from '../OnboardingProvider';

const slotNames: Record<ReminderSlot, string> = {
  morning: 'Morning',
  midday: 'Midday',
  evening: 'Evening',
};

// The board's slot icons and tints, on a 24×24 grid.
const slotIcons: Record<ReminderSlot, ReactNode> = {
  morning: (
    <IconChip tint="#E8955A">
      <Path d="M3 17h18M7 17a5 5 0 0 1 10 0M12 7v3M5.6 10.6l1.8 1.4M18.4 10.6l-1.8 1.4" />
    </IconChip>
  ),
  midday: (
    <IconChip tint="#E8B84A">
      <Circle cx={12} cy={12} r={4} />
      <Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4" />
    </IconChip>
  ),
  evening: (
    <IconChip tint="#8FB3D9">
      <Path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </IconChip>
  ),
};

/** "8:00 AM" for 8:00, "12:30 PM" for 12:30. */
export function formatReminderTime({ hour, minute }: ReminderTime) {
  const suffix = hour < 12 ? 'AM' : 'PM';
  return `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${suffix}`;
}

/**
 * JG 37: the times of day the user wants a reminder. The choice stays local
 * until Remind me or Not now saves it with the other answers. Nothing is
 * scheduled and no notification permission is asked here.
 */
export function ReminderTimesScreen() {
  const { answers, answer, next } = useOnboarding();
  const [slots, setSlots] = useState<ReminderSlots>(
    () => answers.reminderTimes?.slots ?? questions.reminderTimes.suggested,
  );
  const [editing, setEditing] = useState<ReminderSlot | null>(null);
  const allOff = reminderSlots.every((slot) => !slots[slot].on);
  const billing = process.env.EXPO_PUBLIC_BILLING_ENABLED === 'true';

  const change = (
    slot: ReminderSlot,
    value: Partial<ReminderSlots[ReminderSlot]>,
  ) =>
    setSlots((current) => ({
      ...current,
      [slot]: { ...current[slot], ...value },
    }));
  const finish = (remind: boolean) => {
    answer('reminderTimes', { remind, slots });
    next();
  };

  return (
    <OnboardingScaffold
      title="What times suit you best?"
      subtitle="Pick the times that fit your day. Turn off any you don’t need."
      footer={
        <View style={styles.footer}>
          {billing && (
            <ScaledText style={styles.headsUp}>
              Plus a heads-up before your free week ends.
            </ScaledText>
          )}
          <ContinueButton
            label="Remind me"
            disabled={allOff}
            onPress={() => finish(true)}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => finish(false)}
            style={styles.textButton}
          >
            <ScaledText maxFontSizeMultiplier={1.6} style={styles.notNow}>
              Not now
            </ScaledText>
          </Pressable>
        </View>
      }
    >
      <SampleNotification />
      <View style={styles.rows}>
        {reminderSlots.map((slot) => (
          <SlotRow
            key={slot}
            slot={slot}
            on={slots[slot].on}
            time={slots[slot].time}
            onToggle={() => change(slot, { on: !slots[slot].on })}
            onEdit={() => setEditing(slot)}
          />
        ))}
      </View>
      {/* The footer is taller than the one button the scaffold leaves room for. */}
      <View style={{ height: billing ? 84 : 52 }} />
      {editing && (
        <TimeSheet
          name={slotNames[editing]}
          time={slots[editing].time}
          onSave={(time) => {
            change(editing, { time });
            setEditing(null);
          }}
          onCancel={() => setEditing(null)}
        />
      )}
    </OnboardingScaffold>
  );
}

function SampleNotification() {
  const text = 'Today’s challenge is ready. You’ve got this.';
  return (
    <View
      accessible
      accessibilityLabel={`Sample reminder from JustGO at 8:00 AM: ${text}`}
      style={styles.card}
    >
      <View style={styles.appIcon}>
        <ScaledText maxFontSizeMultiplier={1.2} style={styles.appIconText}>
          GO
        </ScaledText>
      </View>
      <View style={styles.cardBody}>
        <View style={styles.cardHead}>
          <ScaledText style={styles.cardApp}>JustGO</ScaledText>
          <ScaledText style={styles.cardTime}>8:00 AM</ScaledText>
        </View>
        <ScaledText style={styles.cardText}>{text}</ScaledText>
      </View>
    </View>
  );
}

function SlotRow({
  slot,
  on,
  time,
  onToggle,
  onEdit,
}: {
  slot: ReminderSlot;
  on: boolean;
  time: ReminderTime;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const name = slotNames[slot];
  const shown = formatReminderTime(time);
  return (
    <View style={[styles.row, on ? styles.rowOn : styles.rowOff]}>
      {slotIcons[slot]}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${name} time, ${shown}`}
        accessibilityHint="Opens a time picker"
        onPress={onEdit}
        style={styles.rowTime}
      >
        <ScaledText style={styles.slotName}>{name}</ScaledText>
        <View style={styles.timeLine}>
          <ScaledText style={[styles.time, !on && styles.timeOff]}>
            {shown}
          </ScaledText>
          <Svg
            width={14}
            height={14}
            viewBox="0 0 24 24"
            fill="none"
            stroke={onboardingColors.muted}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <Path d="m9 6 6 6-6 6" />
          </Svg>
        </View>
      </Pressable>
      <Pressable
        accessibilityRole="switch"
        accessibilityLabel={`${name} reminder`}
        accessibilityState={{ checked: on }}
        aria-checked={on}
        hitSlop={10}
        onPress={onToggle}
        style={[styles.switch, on ? styles.switchOn : styles.switchOff]}
      >
        <View style={[styles.thumb, on ? styles.thumbOn : styles.thumbOff]} />
      </Pressable>
    </View>
  );
}

const rowHeight = 26;
const visibleRows = 7;
const hours = Array.from({ length: 12 }, (_, index) => String(index + 1));
const minutes = Array.from({ length: 60 }, (_, index) =>
  String(index).padStart(2, '0'),
);
const halves = ['AM', 'PM'];

/** JG 37's time sheet: hour, minute and AM or PM wheels with Save and Cancel. */
function TimeSheet({
  name,
  time,
  onSave,
  onCancel,
}: {
  name: string;
  time: ReminderTime;
  onSave: (time: ReminderTime) => void;
  onCancel: () => void;
}) {
  const reduceMotion = useReduceMotion();
  const board = useBoardInsets();
  const surface = useRef<ViewInstance>(null);
  useModalIsolation(surface);
  // The hour wheel's index is 0 for 1 o'clock through 11 for 12 o'clock.
  const [hour, setHour] = useState((time.hour % 12 || 12) - 1);
  const [minute, setMinute] = useState(time.minute);
  const [half, setHalf] = useState(time.hour < 12 ? 0 : 1);
  const save = () => onSave({ hour: ((hour + 1) % 12) + half * 12, minute });

  return (
    <Modal
      transparent
      visible
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={onCancel}
      statusBarTranslucent
    >
      <View style={styles.scrim} />
      <View
        ref={surface}
        accessibilityViewIsModal
        accessibilityLabel={`${name} time`}
        style={[styles.sheet, { height: board.bottom(400) }]}
      >
        <Svg
          width="100%"
          height="100%"
          style={StyleSheet.absoluteFill}
          aria-hidden
        >
          <Defs>
            <LinearGradient id="reminder-sheet" x1="0" y1="0" x2="0" y2="1">
              <Stop offset={0} {...stopPaint('#183856')} />
              <Stop offset={1} {...stopPaint('#11293F')} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#reminder-sheet)" />
        </Svg>
        {/* The board's `radial-gradient(70% 45% at 50% 0%)`: an ellipse whose
            radii are 70% of the sheet's width and 45% of its height, centered
            on the top edge. The box is that ellipse's bounds. */}
        <View testID="time-sheet-glow" aria-hidden style={styles.glow}>
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="reminder-glow" cx="50%" cy="50%" r="50%">
                <Stop offset={0} {...stopPaint('rgba(252, 225, 203, 0.2)')} />
                <Stop offset={1} {...stopPaint('rgba(252, 225, 203, 0)')} />
              </RadialGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#reminder-glow)" />
          </Svg>
        </View>
        <View style={styles.grabber} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close"
          onPress={onCancel}
          style={styles.close}
        >
          <Svg
            width={18}
            height={18}
            viewBox="0 0 18 18"
            fill="none"
            stroke={onboardingColors.text}
            strokeWidth={2}
            strokeLinecap="round"
          >
            <Path d="M2 2l14 14M16 2 2 16" />
          </Svg>
        </Pressable>
        <View style={styles.wheels}>
          <View style={styles.band} />
          <Wheel
            label="Hour"
            itemLabel={(value) => `Hour ${value}`}
            values={hours}
            index={hour}
            onChange={setHour}
            width={40}
            align="flex-end"
            wraps
          />
          <Wheel
            label="Minute"
            itemLabel={(value) => `Minute ${value}`}
            values={minutes}
            index={minute}
            onChange={setMinute}
            width={40}
            align="center"
            wraps
          />
          <Wheel
            label="AM or PM"
            itemLabel={(value) => value}
            values={halves}
            index={half}
            onChange={setHalf}
            width={44}
            align="flex-start"
          />
        </View>
        <View style={[styles.sheetFooter, { bottom: board.bottom(40) }]}>
          <ContinueButton label="Save" onPress={save} />
          <Pressable
            accessibilityRole="button"
            onPress={onCancel}
            style={styles.textButton}
          >
            <ScaledText maxFontSizeMultiplier={1.6} style={styles.cancel}>
              Cancel
            </ScaledText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// The board's wheel rows grow smaller and fainter away from the band.
const fadeByDistance = [
  { fontSize: 21, opacity: 1, fontFamily: fontFamilies.medium },
  { fontSize: 18, opacity: 0.55, fontFamily: fontFamilies.regular },
  { fontSize: 16, opacity: 0.3, fontFamily: fontFamilies.regular },
  { fontSize: 14, opacity: 0.14, fontFamily: fontFamilies.regular },
] as const;

/**
 * One wheel: a list that snaps to 26pt rows with the picked row in the band.
 * Dragging or flinging a row into the band, or tapping it, picks it. A wheel that `wraps`
 * repeats its values, so 59 sits above 00 and 12 above 1, and returns to the
 * middle copy once it settles. Only the middle copy reaches VoiceOver and the
 * keyboard, so each value is listed once.
 */
function Wheel({
  label,
  itemLabel,
  values,
  index,
  onChange,
  width,
  align,
  wraps = false,
}: {
  label: string;
  /** Each row's name, so VoiceOver tells an hour from a minute. */
  itemLabel: (value: string) => string;
  values: readonly string[];
  index: number;
  onChange: (index: number) => void;
  width: number;
  align: 'flex-start' | 'center' | 'flex-end';
  wraps?: boolean;
}) {
  const list = useRef<ScrollViewInstance>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  const count = values.length;
  // At least 60 rows on each side of the middle copy, more than a fling covers.
  const copies = wraps ? 2 * Math.ceil(60 / count) + 1 : 1;
  const middle = Math.floor(copies / 2) * count;
  // The row in the band, counted across every copy.
  const [row, setRow] = useState(middle + index);
  const pad = rowHeight * Math.floor(visibleRows / 2);
  const scrollTo = (target: number, animated: boolean) =>
    list.current?.scrollTo({ y: target * rowHeight, animated });
  // A scroll picks a row only while the user drives it: a finger on the
  // wheel, or within 150 ms of a lifted finger, a fling or a mouse wheel.
  // Focus scrolls a wheel too, when Tab, Full Keyboard Access or VoiceOver
  // brings a row into view, and that must not change the time.
  const input = useRef({ dragging: false, touching: false, movedAt: -1e9 });
  const moved = () => {
    input.current.movedAt = Date.now();
  };
  const lift = () => {
    input.current.touching = false;
    moved();
  };
  // Stable, so a scroll re-renders only the rows whose fade changes.
  const pick = useCallback(
    (position: number) => {
      // A settle still pending from a focus scroll would restore the old pick.
      clearTimeout(settle.current);
      setRow(position);
      onChange(position % count);
      list.current?.scrollTo({ y: position * rowHeight, animated: true });
    },
    [count, onChange],
  );
  return (
    <ScrollView
      ref={list}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      // Web and native ScrollViews grow by default, which spread the wheels
      // apart. Each keeps the board's width.
      style={{ width, flexGrow: 0, height: rowHeight * visibleRows }}
      contentContainerStyle={{ paddingVertical: pad }}
      showsVerticalScrollIndicator={false}
      snapToInterval={rowHeight}
      decelerationRate="fast"
      scrollEventThrottle={16}
      onLayout={() => scrollTo(row, false)}
      onScrollBeginDrag={() => {
        input.current.dragging = true;
      }}
      onScrollEndDrag={() => {
        input.current.dragging = false;
        moved();
      }}
      onTouchStart={() => {
        input.current.touching = true;
      }}
      onTouchEnd={lift}
      onTouchCancel={lift}
      {...(Platform.OS === 'web' ? { onWheel: moved } : {})}
      onScroll={(event) => {
        const at = Math.min(
          Math.max(
            Math.round(event.nativeEvent.contentOffset.y / rowHeight),
            0,
          ),
          copies * count - 1,
        );
        const value = at % count;
        const { dragging, touching, movedAt } = input.current;
        const driven = dragging || touching || Date.now() - movedAt < 150;
        if (driven) moved();
        if (at !== row) setRow(at);
        if (driven && value !== index) onChange(value);
        // Once still, the band holds the pick: the row a user scrolled to, or
        // the earlier pick after any other scroll. A wrapping wheel also
        // returns to its middle copy.
        const picked = driven ? value : index;
        clearTimeout(settle.current);
        settle.current = setTimeout(() => {
          if (at === middle + picked) return;
          setRow(middle + picked);
          scrollTo(middle + picked, picked !== value);
        }, 150);
      }}
    >
      {Array.from({ length: copies }, () => values)
        .flat()
        .map((value, position) => (
          <WheelRow
            key={position}
            position={position}
            value={value}
            label={itemLabel(value)}
            checked={position % count === index}
            listed={position >= middle && position < middle + count}
            distance={Math.min(Math.abs(position - row), 3)}
            align={align}
            onPick={pick}
          />
        ))}
    </ScrollView>
  );
}

const WheelRow = memo(function WheelRow({
  position,
  value,
  label,
  checked,
  listed,
  distance,
  align,
  onPick,
}: {
  position: number;
  value: string;
  label: string;
  checked: boolean;
  /** False for a repeated row, which VoiceOver and the keyboard skip. */
  listed: boolean;
  distance: number;
  align: 'flex-start' | 'center' | 'flex-end';
  onPick: (position: number) => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      aria-hidden={!listed}
      // Not `focusable`: react-native-web's Pressable sets its own tabIndex.
      tabIndex={listed ? 0 : -1}
      onPress={() => onPick(position)}
      style={[styles.wheelRow, { alignItems: align }]}
    >
      <ScaledText
        maxFontSizeMultiplier={1}
        style={[styles.wheelText, fadeByDistance[distance]]}
      >
        {value}
      </ScaledText>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    marginTop: 40,
    marginHorizontal: -2,
    transform: [{ rotate: '-2.5deg' }],
    borderRadius: 18,
    backgroundColor: 'rgba(249, 239, 232, 0.92)',
    boxShadow: '0 10px 26px rgba(3, 12, 22, 0.45)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  appIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#102C49',
    alignItems: 'center',
    justifyContent: 'center',
  },
  appIconText: {
    ...displayFont,
    fontSize: 13,
    lineHeight: 16,
    color: onboardingColors.peach,
  },
  cardBody: { flex: 1 },
  cardHead: { flexDirection: 'row', justifyContent: 'space-between' },
  cardApp: {
    fontFamily: fontFamilies.semibold,
    fontSize: 13,
    lineHeight: 16,
    color: '#0B2133',
  },
  cardTime: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 16,
    color: 'rgba(11, 33, 51, 0.55)',
  },
  cardText: {
    marginTop: 3,
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 17,
    color: 'rgba(11, 33, 51, 0.82)',
  },
  rows: { marginTop: 23, marginHorizontal: -18, gap: 10 },
  row: {
    minHeight: 78,
    borderRadius: 14,
    borderWidth: 1.5,
    boxShadow: `0 3px 0 ${onboardingColors.rowLip}`,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
  },
  rowOn: {
    borderColor: 'rgba(252, 225, 203, 0.38)',
    backgroundColor: 'rgba(252, 225, 203, 0.08)',
  },
  rowOff: {
    borderColor: onboardingColors.rowBorder,
    backgroundColor: onboardingColors.rowFill,
  },
  // The board sets the name 19pt and the time 37pt below the row's top.
  rowTime: { flex: 1, gap: 1, paddingTop: 14, paddingBottom: 12 },
  slotName: {
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 16,
    color: onboardingColors.muted,
  },
  timeLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  time: {
    ...displayFont,
    fontSize: 22,
    lineHeight: 28,
    color: onboardingColors.text,
  },
  timeOff: { color: 'rgba(249, 239, 232, 0.45)' },
  switch: { width: 50, height: 30, borderRadius: 15, padding: 3 },
  switchOn: { backgroundColor: onboardingColors.peach },
  switchOff: { backgroundColor: onboardingColors.track },
  thumb: { width: 24, height: 24, borderRadius: 12 },
  thumbOn: { marginLeft: 20, backgroundColor: '#102C49' },
  thumbOff: { backgroundColor: 'rgba(249, 239, 232, 0.62)' },
  footer: { marginBottom: -8 },
  headsUp: {
    marginHorizontal: 18,
    marginBottom: 18,
    textAlign: 'center',
    fontFamily: fontFamilies.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: 'rgba(249, 239, 232, 0.70)',
  },
  textButton: {
    marginTop: 12,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notNow: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 18,
    color: onboardingColors.muted,
  },
  cancel: {
    fontFamily: fontFamilies.semibold,
    fontSize: 15,
    lineHeight: 18,
    color: 'rgba(249, 239, 232, 0.72)',
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(4, 14, 24, 0.58)',
  },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    overflow: 'hidden',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
    borderColor: 'rgba(249, 239, 232, 0.14)',
    boxShadow: '0 -18px 40px rgba(2, 10, 18, 0.45)',
  },
  grabber: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    width: 40,
    height: 5,
    borderRadius: 9,
    backgroundColor: 'rgba(249, 239, 232, 0.28)',
  },
  close: {
    position: 'absolute',
    top: 6,
    right: 9,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glow: {
    position: 'absolute',
    left: '-20%',
    width: '140%',
    top: '-45%',
    height: '90%',
  },
  wheels: {
    position: 'absolute',
    left: 24,
    right: 24,
    top: 44,
    height: rowHeight * visibleRows,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 22,
  },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 74,
    height: 34,
    borderRadius: 10,
    backgroundColor: 'rgba(249, 239, 232, 0.10)',
  },
  wheelRow: { height: rowHeight, justifyContent: 'center' },
  wheelText: {
    lineHeight: rowHeight,
    color: onboardingColors.text,
    fontVariant: ['tabular-nums'],
  },
  sheetFooter: { position: 'absolute', left: 18, right: 18 },
});
