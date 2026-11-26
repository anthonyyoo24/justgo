import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { welcomeArtwork, welcomeBackgroundColor } from './welcome-artwork';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import { themes } from '../../../theme/palettes';
import { fontFamilies, layout, radii, spacing } from '../../../theme/tokens';

// The night artwork is the same in both themes, so Welcome always reads the
// navy roles.
const night = themes.dark.colors;

export function WelcomeView({
  disabled = false,
  error = '',
  connectionReference,
  onContinue,
  signInButtons,
  onRetry,
  retryLabel = 'Retry connection',
}: {
  disabled?: boolean;
  error?: string;
  connectionReference?: string | null;
  onContinue: () => void;
  signInButtons?: ReactNode;
  onRetry?: (() => void) | undefined;
  retryLabel?: string | undefined;
}) {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const wordmarkGrowth = 66 * (Math.min(fontScale, 1.5) - 1);
  return (
    <View style={styles.screen}>
      <StatusBar style="light" />
      <Image
        source={welcomeArtwork}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        cachePolicy="memory-disk"
        priority="high"
        transition={0}
        accessible={false}
      />
      <ScrollView
        bounces={false}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: Math.max(
              insets.top + spacing.xl,
              height * 0.28 - wordmarkGrowth,
            ),
          },
        ]}
      >
        <View style={[styles.hero, { gap: Math.max(44, height * 0.18 - 66) }]}>
          <Text
            accessibilityRole="header"
            maxFontSizeMultiplier={1.5}
            style={styles.wordmark}
          >
            JustGO
          </Text>
          <Text style={styles.headline}>{'A little courage.\nEvery day.'}</Text>
        </View>
        <View style={styles.spacer} />
        <View style={styles.footer}>
          {!!error && (
            <Text
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              style={styles.error}
            >
              {error}
            </Text>
          )}
          {__DEV__ && !!error && !!connectionReference && (
            <Text selectable style={styles.error}>
              {connectionReference}
            </Text>
          )}
          {!!error && onRetry && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={retryLabel}
              onPress={onRetry}
              style={styles.retry}
            >
              <Text style={styles.buttonLabel}>{retryLabel}</Text>
            </Pressable>
          )}
          {!!signInButtons && (
            <Text style={styles.disclosure}>
              Signing in saves your challenge history, feelings and reflections
              to JustGO’s cloud to sync across devices. Saved entries on this
              phone are included.
            </Text>
          )}
          {signInButtons}
        </View>
      </ScrollView>
      <View
        style={[
          styles.actions,
          { paddingBottom: Math.max(insets.bottom, spacing.xxl) },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue"
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={onContinue}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          <Text style={styles.buttonLabel}>Continue</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: welcomeBackgroundColor },
  content: {
    flexGrow: 1,
    paddingHorizontal: spacing.xl,
    alignItems: 'center',
  },
  hero: {
    width: '100%',
    alignItems: 'center',
  },
  wordmark: {
    fontFamily: fontFamilies.display,
    fontSize: 60,
    fontWeight: '400',
    letterSpacing: -1.2,
    lineHeight: 66,
    color: night.text,
    textAlign: 'center',
  },
  headline: {
    fontFamily: fontFamilies.display,
    fontSize: 20,
    lineHeight: 23,
    textAlign: 'center',
    color: night.text,
    letterSpacing: 0,
  },
  spacer: { flexGrow: 1, minHeight: spacing.xl },
  footer: { width: '100%', maxWidth: layout.maxContentWidth, gap: 18 },
  actions: {
    width: '100%',
    maxWidth: layout.maxContentWidth + 2 * spacing.xl,
    alignSelf: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 18,
  },
  button: {
    minHeight: layout.buttonHeight,
    backgroundColor: night.primary,
    borderRadius: radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
  },
  buttonLabel: {
    fontFamily: fontFamilies.medium,
    fontSize: 12,
    lineHeight: 18,
    color: night.onPrimary,
  },
  pressed: { opacity: 0.7 },
  retry: {
    minHeight: layout.minTouchTarget,
    backgroundColor: night.card,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
  },
  error: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    color: night.errorText,
  },
  disclosure: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    color: night.text,
  },
});
