import { feelingChoices, type FeelingCode } from '@justgo/contracts';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies } from '../../theme/tokens';
import { challengeScale } from '../challenges/challenge-design';
import { FeelingFace } from './FeelingFace';
import { useReflectionKeyboard } from './useReflectionKeyboard';

// Keep input choices and history labels on the same versioned feeling scale.
export const feelingOptions = feelingChoices;

export function ReflectionView({
  feeling,
  text,
  onFeelingChange,
  onTextChange,
  onSubmit,
  busy = false,
  savingVisible = false,
  editing = false,
  error,
}: {
  feeling: FeelingCode | null;
  text: string;
  onFeelingChange: (value: FeelingCode | null) => void;
  onTextChange: (value: string) => void;
  onSubmit: () => void;
  busy?: boolean;
  savingVisible?: boolean;
  editing?: boolean;
  error?: string | null;
}) {
  const { colors, keyboard } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const scale = Math.min(width, 390) / 390;
  const headerScale = challengeScale(width);
  const hasInput = feeling !== null || text.trim().length > 0;
  const inactive = busy;
  const buttonLabel = hasInput ? 'Save Reflection' : 'Skip';
  const size = 52 * scale;
  const {
    scrollRef,
    inputHeight,
    paddingBottom,
    onFocus,
    onBlur,
    onViewportLayout,
    onSectionLayout,
    onInputLayout,
    onContentSizeChange,
  } = useReflectionKeyboard(228 * scale);
  return (
    <SafeAreaView
      style={[styles.flex, { backgroundColor: colors.background }]}
      edges={['top', 'bottom', 'left', 'right']}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scrollRef}
          testID="reflection-scroll"
          style={styles.viewport}
          onLayout={onViewportLayout}
          onContentSizeChange={onContentSizeChange}
          contentContainerStyle={[
            styles.scroll,
            {
              paddingHorizontal: 20 * scale,
              paddingBottom,
            },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text
              style={[
                styles.headerTitle,
                {
                  color: colors.text,
                  fontSize: 17 * headerScale,
                  lineHeight: 22 * headerScale,
                },
              ]}
            >
              Reflection
            </Text>
          </View>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.text }]}
          >
            How do you feel?
          </Text>
          <Text style={[styles.qualifier, { color: colors.mutedText }]}>
            Compared to before the challenge.
          </Text>
          <Text style={[styles.choose, { color: colors.mutedText }]}>
            Choose one.
          </Text>
          <View style={styles.feelings} accessibilityRole="radiogroup">
            {feelingOptions.map((option) => {
              const selected = feeling === option.code;
              const faded = feeling !== null && !selected;
              return (
                <Pressable
                  key={option.code}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityHint={
                    selected ? 'Tap again to clear this feeling' : undefined
                  }
                  accessibilityState={{
                    checked: selected,
                    disabled: inactive || editing,
                  }}
                  aria-checked={selected}
                  disabled={inactive || editing}
                  onPress={() => onFeelingChange(selected ? null : option.code)}
                  style={styles.feelingChoice}
                  testID={`feeling-${option.code}`}
                >
                  <View
                    testID={`feeling-face-${option.code}`}
                    style={faded && styles.faded}
                  >
                    <FeelingFace
                      feeling={option.code}
                      selected={selected}
                      size={size}
                    />
                  </View>
                  <Text
                    style={[
                      styles.feelingLabel,
                      { color: colors.mutedText },
                      selected && [
                        styles.selectedLabel,
                        { color: colors.primary },
                      ],
                      {
                        fontSize:
                          Math.max(10, 11 * scale) * Math.max(1, fontScale),
                      },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          <View
            testID="reflection-section"
            onLayout={onSectionLayout}
            style={[styles.reflectionSection, { marginTop: 38 * scale }]}
          >
            <View style={styles.reflectionHeadingRow}>
              <Text
                accessibilityRole="header"
                style={[styles.reflectionHeading, { color: colors.text }]}
              >
                Your reflection
              </Text>
              <Text
                style={[
                  styles.optional,
                  { backgroundColor: colors.chip, color: colors.primary },
                ]}
              >
                Optional
              </Text>
            </View>
            <Text style={[styles.prompt, { color: colors.mutedText }]}>
              What went well? What was hard? What would you try next time?
            </Text>
            <TextInput
              accessibilityLabel="Your reflection"
              testID="reflection-input"
              multiline
              scrollEnabled
              textAlignVertical="top"
              placeholder="How did it go, and why do you feel this way?"
              placeholderTextColor={colors.mutedText}
              keyboardAppearance={keyboard}
              value={text}
              onChangeText={onTextChange}
              onFocus={onFocus}
              onBlur={onBlur}
              onLayout={onInputLayout}
              editable
              maxLength={10000}
              style={[
                styles.input,
                {
                  backgroundColor: colors.field,
                  borderColor: colors.fieldBorder,
                  color: colors.text,
                  height: inputHeight,
                  minHeight: inputHeight,
                },
              ]}
            />
          </View>
          {!!error && (
            <Text
              accessibilityRole="alert"
              style={[styles.error, { color: colors.errorText }]}
            >
              {error}
            </Text>
          )}
        </ScrollView>
        <View
          style={[
            styles.footer,
            {
              backgroundColor: colors.background,
              paddingHorizontal: 20 * scale,
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              savingVisible ? 'Saving reflection' : buttonLabel
            }
            accessibilityState={{
              disabled: busy,
              busy: savingVisible,
            }}
            disabled={busy}
            onPress={onSubmit}
            testID="reflection-submit"
            style={[
              styles.primaryButton,
              {
                backgroundColor: colors.primary,
                boxShadow: `0px 4px 0px ${colors.primaryLip}`,
              },
            ]}
          >
            {savingVisible ? (
              <ActivityIndicator
                color={colors.onPrimary}
                size="small"
                accessible={false}
                testID="reflection-submit-spinner"
              />
            ) : (
              <Text style={[styles.primaryLabel, { color: colors.onPrimary }]}>
                {buttonLabel}
              </Text>
            )}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  viewport: { flex: 1, minHeight: 0 },
  scroll: { flexGrow: 1, width: '100%', maxWidth: 420, alignSelf: 'center' },
  header: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    letterSpacing: -0.15,
  },
  title: {
    marginTop: 18,
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 30,
    lineHeight: 35,
    letterSpacing: -0.5,
    textAlign: 'center',
  },
  qualifier: {
    marginTop: 10,
    fontFamily: fontFamilies.medium,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  choose: {
    marginTop: 4,
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  feelings: {
    marginTop: 28,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 3,
  },
  feelingChoice: {
    flex: 1,
    minWidth: 0,
    minHeight: 92,
    alignItems: 'center',
    gap: 10,
  },
  faded: { opacity: 0.55 },
  feelingLabel: {
    fontFamily: fontFamilies.medium,
    lineHeight: 14,
    textAlign: 'center',
  },
  selectedLabel: { fontFamily: fontFamilies.bold },
  reflectionSection: { gap: 8 },
  reflectionHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  reflectionHeading: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    fontSize: 19,
    lineHeight: 23,
  },
  optional: {
    overflow: 'hidden',
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 9,
    fontFamily: fontFamilies.bold,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  prompt: {
    fontFamily: fontFamilies.medium,
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  input: {
    marginTop: 6,
    width: '100%',
    borderWidth: 1.5,
    borderRadius: 20,
    padding: 16,
    fontFamily: fontFamilies.regular,
    fontSize: 15,
    lineHeight: 22,
  },
  error: {
    marginTop: 12,
    fontFamily: fontFamilies.medium,
    fontSize: 13,
    lineHeight: 19,
  },
  footer: {
    flexShrink: 0,
    width: '100%',
    maxWidth: 420,
    alignSelf: 'center',
    paddingTop: 10,
    paddingBottom: 12,
  },
  primaryButton: {
    minHeight: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: {
    fontFamily: fontFamilies.semibold,
    fontSize: 16,
  },
});
