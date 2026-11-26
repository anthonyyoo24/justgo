import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import {
  feelingChoices,
  venues,
  type FeelingCode,
  type Venue,
} from '@justgo/contracts';
import type { ProgressEntry } from '../../types';
import { VenueIcon } from '../../../../components/VenueIcon';
import { fontFamilies } from '../../../../theme/tokens';
import { useTheme } from '../../../../platform/appearance/appearance';
import { FeelingFace } from '../../../reflections/FeelingFace';
import { activityTime } from '../../calendar-dates';
import { SlidingEntryDetails } from './SlidingEntryDetails';
import { DayReflectionPlaceholder } from '../reflection-editor/DayReflectionEditor';
const entryBottomPadding = 20;
// Board D2E leaves 36 under the actions of the rep being edited. The extra 16
// sits on the row, outside the editor, so revealing the editor ends at its
// actions.
const editingBottomPadding = entryBottomPadding + 16;
const ringSize = 36;
const ringGap = 14;
// Boards D2 and D2C draw the chips and the Edit pill 30 tall inside their
// borders, so padding fills the content to 30 and the border adds what it
// renders: 1px in Chrome, which floors a 1.5px border, and 1.5pt on a phone.
const chipContentHeight = 30;
const faceSize = 22;
const emptyMarkSize = 20;
const editTextLine = 17;
const noFeeling = 'No feeling yet';
const feelingLabel = (feeling: FeelingCode | null) =>
  feelingChoices.find((option) => option.code === feeling)?.label ?? null;
// The row's name repeats the chip's visible text, recorded or not.
const feelingName = (feeling: FeelingCode | null) => {
  const label = feelingLabel(feeling);
  return label ? `Feeling: ${label}` : noFeeling;
};

const venueLabel = (venue: Venue) =>
  venues.find((option) => option.id === venue)?.label ?? venue;

// Board D2VB1 draws the venue as an icon in a round badge with no word, so
// the row's accessible name carries the venue.
function VenueBadge({ venue }: { venue: Venue }) {
  const { colors } = useTheme();
  return (
    <View
      testID="entry-venue"
      style={[
        styles.venueBadge,
        {
          backgroundColor: colors.groundSheet.venueFill,
          borderColor: colors.groundSheet.venueBorder,
        },
      ]}
    >
      <VenueIcon
        venue={venue}
        size={16}
        color={colors.groundSheet.venueIcon}
        strokeWidth={1.8}
      />
    </View>
  );
}

function FeelingChip({ feeling }: { feeling: FeelingCode | null }) {
  const { colors } = useTheme();
  if (!feeling)
    return (
      <View
        testID="entry-feeling"
        style={[
          styles.chip,
          styles.emptyChip,
          { borderColor: colors.groundSheet.emptyBorder },
        ]}
      >
        <Svg
          testID="empty-feeling-circle"
          width={emptyMarkSize}
          height={emptyMarkSize}
          viewBox="0 0 20 20"
          aria-hidden
        >
          <Circle
            cx="10"
            cy="10"
            // A 1.5 border inside a 20pt box, as boards D2 and D2C draw it.
            r="9.25"
            fill="none"
            stroke={colors.groundSheet.emptyMark}
            strokeWidth="1.5"
            strokeDasharray="2.2 2.2"
          />
        </Svg>
        <Text
          style={[
            styles.emptyChipText,
            { color: colors.groundSheet.emptyText },
          ]}
        >
          {noFeeling}
        </Text>
      </View>
    );
  return (
    <View
      testID="entry-feeling"
      style={[
        styles.chip,
        {
          backgroundColor: colors.groundSheet.raisedFill,
          borderColor: colors.panelBorder,
          borderWidth: colors.groundSheet.chipBorderWidth,
        },
      ]}
    >
      <FeelingFace
        feeling={feeling}
        size={faceSize}
        faceSize={17}
        selected={false}
      />
      <Text style={[styles.chipText, { color: colors.text }]}>
        {feelingLabel(feeling)}
      </Text>
    </View>
  );
}

// Boards D2 and D2C draw the action icons on a 24 grid.
function ReflectionPencil({ color }: { color: string }) {
  return (
    <Svg
      testID="edit-reflection-pencil"
      width={13}
      height={13}
      viewBox="0 0 24 24"
      style={{ flexShrink: 0 }}
      aria-hidden
    >
      <Path
        d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4"
        fill="none"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function SavedReflection({
  text,
  onEdit,
}: {
  text: string;
  onEdit?: (() => void) | undefined;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID="reflection-content"
      style={[
        styles.reflection,
        {
          backgroundColor: colors.panel,
          borderColor: colors.groundBorder,
        },
      ]}
    >
      <Text style={[styles.boxLabel, { color: colors.sectionLabel }]}>
        Saved reflection
      </Text>
      <Text style={[styles.reflectionText, { color: colors.text }]}>
        {text}
      </Text>
      {onEdit && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Edit reflection"
          onPress={onEdit}
          hitSlop={{ top: 7, bottom: 7 }}
          style={[
            styles.editAction,
            {
              borderColor: colors.groundSheet.pillBorder,
              backgroundColor: colors.groundSheet.pillFill,
            },
          ]}
        >
          <ReflectionPencil color={colors.text} />
          <Text style={[styles.actionText, { color: colors.text }]}>Edit</Text>
        </Pressable>
      )}
    </View>
  );
}

/**
 * Display captured start metadata and caller-owned reflection controls.
 * Only submitted content supplies saved feeling/text; expansion and explicit
 * editing share the row surface without creating a persistence operation here.
 */
type EntryRowProps = {
  entry: ProgressEntry;
  index: number;
  /** The last loaded row of a finished day draws no timeline below its ring. */
  last?: boolean;
  expanded: boolean;
  onToggle: (id: string) => void;
  reduceMotion: boolean;
  onEdit?: ((id: string) => void) | undefined;
  editor?: ReactNode;
  editing?: boolean;
  /** Boards D2E and D2EC draw no venue badge on any rep while one is edited. */
  showVenue?: boolean;
  onEditorOpened?: (() => void) | undefined;
  onDetailsSettled?: (() => void) | undefined;
  onSummaryHeightChange?: ((height: number) => void) | undefined;
};

export const ProgressEntryRow = memo(function ProgressEntryRow({
  entry,
  index,
  last = false,
  expanded,
  onToggle,
  reduceMotion,
  onEdit,
  editor,
  editing = !!editor,
  showVenue = !editing,
  onEditorOpened,
  onDetailsSettled,
  onSummaryHeightChange,
}: EntryRowProps) {
  const { colors } = useTheme();
  const submitted = entry.reflectionStatus === 'submitted';
  const feeling = submitted ? entry.feeling : null;
  const reflection = submitted ? entry.reflectionText?.trim() : null;
  const opened = (!!reflection && expanded) || editing;
  // The accessible name keeps its long-standing wording; the board shows
  // sentence case on screen.
  const [action, shownAction] =
    editing && !reflection
      ? ['Cancel', 'Cancel']
      : opened
        ? ['Hide Reflection', 'Hide reflection']
        : reflection
          ? ['View Reflection', 'View reflection']
          : ['Add reflection', 'Add reflection'];
  const actionable = !!reflection || !!onEdit;
  const Row = actionable ? Pressable : View;
  const time = activityTime(entry.startedAt, entry.timeZone);

  return (
    <View style={[styles.entry, editing && styles.editingEntry]}>
      {!last && (
        <View
          testID="entry-timeline"
          aria-hidden
          style={[styles.timeline, { backgroundColor: colors.groundBorder }]}
        />
      )}
      <Row
        onLayout={
          onSummaryHeightChange
            ? ({ nativeEvent: { layout } }) =>
                onSummaryHeightChange(
                  Math.max(
                    styles.entry.minHeight,
                    layout.y + layout.height + entryBottomPadding,
                  ),
                )
            : undefined
        }
        accessible
        accessibilityRole={actionable ? 'button' : undefined}
        accessibilityLabel={`Rep ${index + 1}. ${entry.instruction}. ${time}. Venue: ${venueLabel(entry.venue)}. ${feelingName(feeling)}${actionable ? `. ${action}` : ''}`}
        accessibilityState={actionable ? { expanded: opened } : undefined}
        onPress={() =>
          (reflection || editing ? onToggle : onEdit)?.(entry.attemptId)
        }
        hitSlop={actionable ? { top: 12, bottom: 12 } : undefined}
        style={styles.entryRow}
      >
        <View
          testID="entry-ring"
          style={[
            styles.ring,
            {
              borderColor: colors.ring,
              backgroundColor: colors.chip,
            },
          ]}
        >
          <Text style={[styles.ordinal, { color: colors.text }]}>
            {index + 1}
          </Text>
        </View>
        <View style={styles.entryMain}>
          <Text style={[styles.time, { color: colors.sectionLabel }]}>
            {time}
          </Text>
          <Text
            numberOfLines={opened ? undefined : 2}
            style={[styles.entryTitle, { color: colors.text }]}
          >
            {entry.instruction}
          </Text>
          <View testID="entry-metadata-row" style={styles.entryMeta}>
            {/* The accessible name still carries a hidden venue. */}
            {showVenue && <VenueBadge venue={entry.venue} />}
            <FeelingChip feeling={feeling} />
            {/* While editing, the editor's Cancel pill is the way out (D2E). */}
            {actionable && !editing && (
              <View
                testID="reflection-action"
                // Board D2 sets the plus 4 from its label and the chevron 3.
                style={[styles.reflectionAction, { gap: reflection ? 3 : 4 }]}
              >
                {!reflection && (
                  <Svg
                    testID="add-reflection-icon"
                    width={14}
                    height={14}
                    viewBox="0 0 24 24"
                    style={{ flexShrink: 0 }}
                    aria-hidden
                  >
                    <Path
                      d="M12 5v14M5 12h14"
                      fill="none"
                      stroke={colors.text}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
                <Text style={[styles.actionText, { color: colors.text }]}>
                  {shownAction}
                </Text>
                {!!reflection && (
                  <Svg
                    testID="reflection-chevron"
                    width={14}
                    height={14}
                    viewBox="0 0 24 24"
                    style={{ flexShrink: 0 }}
                    aria-hidden
                  >
                    <Path
                      d={opened ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'}
                      fill="none"
                      stroke={colors.text}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                )}
              </View>
            )}
          </View>
        </View>
      </Row>
      {actionable && (
        <View style={styles.details}>
          <SlidingEntryDetails
            open={opened}
            reduceMotion={reduceMotion}
            contentKey={reflection && !editor ? 'saved' : 'editor'}
            onOpened={editing ? onEditorOpened : undefined}
            onSettled={onDetailsSettled}
          >
            {editor ??
              (reflection ? (
                <SavedReflection
                  text={reflection}
                  onEdit={onEdit ? () => onEdit(entry.attemptId) : undefined}
                />
              ) : (
                <DayReflectionPlaceholder />
              ))}
          </SlidingEntryDetails>
        </View>
      )}
    </View>
  );
}, sameEntryRow);

function sameEntryRow(previous: EntryRowProps, next: EntryRowProps) {
  // Progress overlays can reconstruct equivalent display objects. Compare the
  // complete small row value, while keeping callbacks and editor identity honest.
  const fields = Object.keys(previous.entry) as Array<keyof ProgressEntry>;
  return (
    fields.every((field) => previous.entry[field] === next.entry[field]) &&
    previous.index === next.index &&
    previous.last === next.last &&
    previous.expanded === next.expanded &&
    previous.editing === next.editing &&
    previous.showVenue === next.showVenue &&
    previous.onDetailsSettled === next.onDetailsSettled &&
    previous.reduceMotion === next.reduceMotion &&
    previous.editor === next.editor &&
    previous.onToggle === next.onToggle &&
    previous.onEdit === next.onEdit &&
    previous.onEditorOpened === next.onEditorOpened &&
    previous.onSummaryHeightChange === next.onSummaryHeightChange
  );
}

const styles = StyleSheet.create({
  entry: {
    minHeight: ringSize + entryBottomPadding,
    paddingBottom: entryBottomPadding,
  },
  editingEntry: { paddingBottom: editingBottomPadding },
  timeline: {
    position: 'absolute',
    left: ringSize / 2 - 1,
    top: ringSize + 6,
    // Board D2 runs the line 6 into the next ring.
    bottom: -6,
    width: 2,
    borderRadius: 1,
  },
  entryRow: { flexDirection: 'row', gap: ringGap },
  ring: {
    width: ringSize,
    height: ringSize,
    borderRadius: ringSize / 2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  ordinal: {
    fontFamily: fontFamilies.display,
    fontSize: 14,
    lineHeight: 17,
    fontWeight: '700',
  },
  // Board D2 sets the 11 time line 1 below the ring top, and the title 7
  // below it. The 13 line keeps the same centers.
  entryMain: { flex: 1, minWidth: 0 },
  time: {
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 1.4,
  },
  entryTitle: {
    fontFamily: fontFamilies.display,
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
    lineHeight: 22,
    marginTop: 6,
  },
  entryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    columnGap: 12,
    rowGap: 8,
    marginTop: 10,
  },
  // Board D2VB1 pulls the chip 4 closer than the row's 12 gap.
  venueBadge: {
    width: chipContentHeight,
    height: chipContentHeight,
    borderRadius: chipContentHeight / 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -4,
    flexShrink: 0,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 4,
    paddingRight: 11,
    paddingVertical: (chipContentHeight - faceSize) / 2,
    borderRadius: 999,
  },
  emptyChip: {
    borderStyle: 'dashed',
    borderWidth: 1.5,
    paddingVertical: (chipContentHeight - emptyMarkSize) / 2,
  },
  chipText: { fontFamily: fontFamilies.semibold, fontSize: 12, lineHeight: 16 },
  emptyChipText: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    lineHeight: 16,
  },
  reflectionAction: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    minHeight: 30,
  },
  actionText: {
    fontFamily: fontFamilies.semibold,
    fontSize: 12.5,
    lineHeight: editTextLine,
  },
  details: { marginLeft: ringSize + ringGap },
  reflection: {
    borderRadius: 16,
    borderWidth: 1.5,
    // Board D2's 10 label line sits 12 down; the 12 line keeps its center.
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
  reflectionText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 7,
  },
  editAction: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: (chipContentHeight - editTextLine) / 2,
    borderRadius: 999,
    borderWidth: 1.5,
  },
});
