import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { ScaledText } from '../../../components/typography/ScaledText';
import { fontFamilies } from '../../../theme/tokens';
import {
  questions,
  togglePick,
  writeInMaxLength,
  type AnswerValue,
  type ChoiceKey,
  type ChoiceOption,
  type MultiAnswer,
  type MultiKey,
  type OptionValueOf,
} from '../answers';
import { useOnboarding } from '../OnboardingProvider';
import { onboardingColors } from './onboarding-style';

function CheckCircle({ picked }: { picked: boolean }) {
  if (!picked) return <View style={[styles.circle, styles.emptyCircle]} />;
  return (
    <View style={[styles.circle, styles.pickedCircle]}>
      <Svg
        width={13}
        height={13}
        viewBox="0 0 24 24"
        fill="none"
        stroke={onboardingColors.onPeach}
        strokeWidth={3}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M5 12.5l4.5 4.5L19 7.5" />
      </Svg>
    </View>
  );
}

/**
 * Row height and gap: the boards' 50pt rows 10pt apart, n36 and n41's 60pt
 * rows 10pt apart (`'tall'`), the venue board's 46pt rows 8pt apart
 * (`'snug'`), n39's 44pt rows 7pt apart (`true`), or n40's 42pt rows 6pt
 * apart (`'tight'`).
 */
export type ChoiceDensity = boolean | 'tall' | 'snug' | 'tight';

const densities = {
  regular: { minHeight: 50, gap: 10, padding: 6 },
  tall: { minHeight: 60, gap: 10, padding: 9 },
  snug: { minHeight: 46, gap: 8, padding: 6 },
  dense: { minHeight: 44, gap: 7, padding: 5 },
  tight: { minHeight: 42, gap: 6, padding: 5 },
} as const;

/** Per-option leading icons, usually `IconChip`s, keyed by option value. */
export type ChoiceIcons = Readonly<Partial<Record<string, ReactNode>>>;

/**
 * The boards' choice rows (n29 single, n39 multi). A single row shows a check
 * only when picked; a multi row shows an empty circle until picked. A picked
 * option with a write-in opens a short text field inside its row, which then
 * hides the option's detail line.
 */
export function ChoiceList({
  kind,
  options,
  picked,
  writeIns = {},
  dense = false,
  icons = {},
  onPick,
  onWriteIn,
}: {
  kind: 'single' | 'multi';
  options: readonly ChoiceOption[];
  picked: readonly string[];
  writeIns?: Readonly<Record<string, string | undefined>>;
  dense?: ChoiceDensity;
  icons?: ChoiceIcons;
  onPick: (value: string) => void;
  onWriteIn?: (value: string, text: string) => void;
}) {
  const density =
    dense === 'tall' || dense === 'snug' || dense === 'tight'
      ? densities[dense]
      : dense
        ? densities.dense
        : densities.regular;
  return (
    <View
      accessibilityRole={kind === 'single' ? 'radiogroup' : 'list'}
      style={{ gap: density.gap }}
    >
      {options.map((option) => {
        const isPicked = picked.includes(option.value);
        const writeIn = isPicked && onWriteIn ? option.writeIn : undefined;
        const icon = icons[option.value];
        return (
          <View
            key={option.value}
            style={[
              styles.row,
              { minHeight: density.minHeight },
              isPicked && styles.pickedRow,
              writeIn && styles.rowWithField,
            ]}
          >
            <Pressable
              accessibilityRole={kind === 'single' ? 'radio' : 'checkbox'}
              accessibilityState={{ checked: isPicked }}
              aria-checked={isPicked}
              accessibilityLabel={[
                option.label,
                writeIn ? undefined : option.detail,
                option.badge,
              ]
                .filter(Boolean)
                .join(', ')}
              onPress={() => onPick(option.value)}
              style={[
                styles.choice,
                {
                  minHeight: writeIn ? 36 : density.minHeight - 3,
                  paddingVertical: writeIn ? 0 : density.padding,
                },
              ]}
            >
              {icon}
              <View style={styles.labels}>
                <ScaledText style={styles.label}>{option.label}</ScaledText>
                {option.detail !== undefined && !writeIn && (
                  <ScaledText style={styles.detail}>{option.detail}</ScaledText>
                )}
              </View>
              {option.badge !== undefined && (
                <ScaledText style={styles.badge}>{option.badge}</ScaledText>
              )}
              {(isPicked || kind === 'multi') && (
                <CheckCircle picked={isPicked} />
              )}
            </Pressable>
            {writeIn && (
              <TextInput
                accessibilityLabel={writeIn.label}
                placeholder={writeIn.placeholder}
                placeholderTextColor={onboardingColors.fieldPlaceholder}
                maxLength={writeInMaxLength}
                value={writeIns[option.value] ?? ''}
                onChangeText={(text) => onWriteIn?.(option.value, text)}
                style={styles.field}
              />
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * A choice question wired to the store: a single pick replaces the answer,
 * and a multi pick toggles through `togglePick`.
 */
export function ChoiceQuestion<K extends ChoiceKey>({
  answerKey,
  dense,
  icons,
}: {
  answerKey: K;
  dense?: ChoiceDensity | undefined;
  icons?: ChoiceIcons | undefined;
}) {
  const { answers, answer } = useOnboarding();
  const question = questions[answerKey];
  const current: unknown = answers[answerKey];
  const save = (value: unknown) => answer(answerKey, value as AnswerValue<K>);
  if (question.kind === 'single') {
    return (
      <ChoiceList
        kind="single"
        options={question.options}
        picked={typeof current === 'string' ? [current] : []}
        dense={dense ?? false}
        icons={icons ?? {}}
        onPick={save}
      />
    );
  }
  const multiKey = answerKey as MultiKey;
  const multi = current as MultiAnswer | undefined;
  return (
    <ChoiceList
      kind="multi"
      options={question.options}
      picked={multi?.picks ?? []}
      writeIns={multi?.writeIns ?? {}}
      dense={dense ?? false}
      icons={icons ?? {}}
      onPick={(value) =>
        save(
          togglePick(
            multiKey,
            multi as AnswerValue<MultiKey> | undefined,
            value as OptionValueOf<MultiKey>,
          ),
        )
      }
      onWriteIn={(value, text) => {
        const writeIns = Object.fromEntries(
          Object.entries(multi?.writeIns ?? {}).filter(
            (entry): entry is [string, string] =>
              entry[0] !== value && typeof entry[1] === 'string',
          ),
        );
        if (text !== '') writeIns[value] = text;
        save(
          Object.keys(writeIns).length > 0
            ? { picks: multi?.picks ?? [], writeIns }
            : { picks: multi?.picks ?? [] },
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: onboardingColors.rowBorder,
    backgroundColor: onboardingColors.rowFill,
    boxShadow: `0 3px 0 ${onboardingColors.rowLip}`,
  },
  pickedRow: {
    borderColor: onboardingColors.peach,
    backgroundColor: onboardingColors.pickedFill,
    boxShadow: `0 3px 0 ${onboardingColors.peachLip}`,
  },
  rowWithField: { gap: 6, paddingTop: 5, paddingBottom: 12 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  labels: { flex: 1, gap: 2 },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 15,
    lineHeight: 19.5,
    color: onboardingColors.text,
  },
  detail: {
    fontFamily: fontFamilies.medium,
    fontSize: 12.5,
    lineHeight: 16.25,
    color: onboardingColors.muted,
  },
  badge: {
    paddingVertical: 5,
    paddingHorizontal: 8,
    borderRadius: 999,
    overflow: 'hidden',
    backgroundColor: onboardingColors.green,
    color: onboardingColors.onGreen,
    fontFamily: fontFamilies.bold,
    fontSize: 11,
    lineHeight: 11,
    letterSpacing: 0.2,
  },
  circle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyCircle: { borderWidth: 1.5, borderColor: onboardingColors.emptyCheck },
  pickedCircle: { backgroundColor: onboardingColors.peach },
  field: {
    height: 36,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: onboardingColors.backBorder,
    paddingHorizontal: 12,
    backgroundColor: onboardingColors.field,
    color: onboardingColors.text,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
  },
});
