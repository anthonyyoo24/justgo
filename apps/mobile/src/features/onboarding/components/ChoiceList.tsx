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
        strokeWidth={3.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Path d="M5 12.5l4.5 4.5L19 7.5" />
      </Svg>
    </View>
  );
}

/**
 * The boards' choice rows (n29 single, n39 multi). A single row shows a check
 * only when picked; a multi row shows an empty circle until picked. A picked
 * option with a write-in opens a short text field under its row.
 */
export function ChoiceList({
  kind,
  options,
  picked,
  writeIns = {},
  dense = false,
  onPick,
  onWriteIn,
}: {
  kind: 'single' | 'multi';
  options: readonly ChoiceOption[];
  picked: readonly string[];
  writeIns?: Readonly<Record<string, string | undefined>>;
  /** The n39 variant: 44pt rows, 7pt apart. */
  dense?: boolean;
  onPick: (value: string) => void;
  onWriteIn?: (value: string, text: string) => void;
}) {
  return (
    <View
      accessibilityRole={kind === 'single' ? 'radiogroup' : 'list'}
      style={{ gap: dense ? 7 : 10 }}
    >
      {options.map((option) => {
        const isPicked = picked.includes(option.value);
        return (
          <View key={option.value} style={styles.option}>
            <Pressable
              accessibilityRole={kind === 'single' ? 'radio' : 'checkbox'}
              accessibilityState={{ checked: isPicked }}
              accessibilityLabel={
                option.detail
                  ? `${option.label}, ${option.detail}`
                  : option.label
              }
              onPress={() => onPick(option.value)}
              style={[
                styles.row,
                { minHeight: dense ? 44 : 50 },
                isPicked && styles.pickedRow,
              ]}
            >
              <View style={styles.labels}>
                <ScaledText style={styles.label}>{option.label}</ScaledText>
                {option.detail !== undefined && (
                  <ScaledText style={styles.detail}>{option.detail}</ScaledText>
                )}
              </View>
              {(isPicked || kind === 'multi') && (
                <CheckCircle picked={isPicked} />
              )}
            </Pressable>
            {isPicked && option.writeIn && onWriteIn && (
              <TextInput
                accessibilityLabel={option.writeIn.label}
                placeholder={option.writeIn.placeholder}
                placeholderTextColor={onboardingColors.muted}
                maxLength={writeInMaxLength}
                value={writeIns[option.value] ?? ''}
                onChangeText={(text) => onWriteIn(option.value, text)}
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
}: {
  answerKey: K;
  dense?: boolean;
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
  option: { gap: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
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
  labels: { flex: 1, gap: 2 },
  label: {
    fontFamily: fontFamilies.medium,
    fontSize: 16,
    lineHeight: 21,
    color: onboardingColors.text,
  },
  detail: {
    fontFamily: fontFamilies.regular,
    fontSize: 13,
    lineHeight: 17,
    color: onboardingColors.muted,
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
    paddingHorizontal: 12,
    backgroundColor: onboardingColors.field,
    color: onboardingColors.text,
    fontFamily: fontFamilies.regular,
    fontSize: 15,
  },
});
