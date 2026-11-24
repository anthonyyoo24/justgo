import { useRouter, type Href } from 'expo-router';
import type { PropsWithChildren } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '../../platform/appearance/appearance';
import { Ground } from '../Ground';
import { fontFamilies, layout, spacing } from '../../theme/tokens';
import { SettingsIcon } from './SettingsIcon';
import { ScaledText } from '../typography/ScaledText';

export function SettingsPage({
  title,
  titleHidden = false,
  backHref = '/access',
  onBack,
  children,
}: PropsWithChildren<{
  title: string;
  /**
   * Keeps the title for screen readers only, as the no-title boards (S1NT,
   * U1NT, V1NT) draw it. The content then sits 12pt higher.
   */
  titleHidden?: boolean;
  backHref?: Href;
  onBack?: (() => void) | undefined;
}>) {
  const router = useRouter();
  const { colors } = useTheme();
  const { fontScale, width } = useWindowDimensions();
  const expanded = fontScale > 1.3;
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <Ground glow="settings" />
      <View style={[styles.column, styles.headerContainer]}>
        <View style={[styles.header, expanded && styles.expandedHeader]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            accessibilityHint="Return to the previous screen"
            onPress={
              onBack ??
              (() =>
                router.canGoBack() ? router.back() : router.replace(backHref))
            }
            style={({ pressed }) => [styles.back, pressed && styles.pressed]}
          >
            <SettingsIcon name="back" color={colors.text} />
          </Pressable>
          <ScaledText
            accessibilityRole="header"
            maxFontSizeMultiplier={2}
            style={
              titleHidden
                ? styles.hiddenTitle
                : [
                    styles.title,
                    { color: colors.text },
                    expanded && styles.expandedTitle,
                    expanded && width < 360 && styles.narrowTitle,
                  ]
            }
          >
            {title}
          </ScaledText>
          {!expanded && <View style={styles.headerSlot} />}
        </View>
      </View>
      <ScrollView
        style={styles.scrollViewport}
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
        <View
          testID="settings-page-content"
          style={[
            styles.column,
            styles.content,
            titleHidden && styles.contentWithoutTitle,
          ]}
        >
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

// Board S1 draws a bare 24pt back arrow 20pt from the edge and a 21pt title
// centered on it 8pt below the status bar. The arrow keeps a 44pt touch target
// that overhangs its row, and the first group label sits 22pt under the row,
// or 10pt under it where the no-title boards hide the title.
const backOverhang = (layout.minTouchTarget - 24) / 2;

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollViewport: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  column: {
    width: '100%',
    maxWidth: layout.maxContentWidth,
    paddingHorizontal: spacing.lg,
  },
  headerContainer: {
    alignSelf: 'center',
    paddingTop: spacing.sm,
  },
  content: {
    paddingTop: 22,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  contentWithoutTitle: { paddingTop: 10 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 24,
  },
  headerSlot: {
    width: layout.minTouchTarget - backOverhang * 2 + 4,
    flexShrink: 0,
  },
  expandedHeader: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  back: {
    width: layout.minTouchTarget,
    height: layout.minTouchTarget,
    marginVertical: -backOverhang,
    marginLeft: 4 - backOverhang,
    marginRight: -backOverhang,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  title: {
    fontFamily: fontFamilies.display,
    fontSize: 21,
    lineHeight: 23,
    fontWeight: '700',
    letterSpacing: -0.3,
    flex: 1,
    marginHorizontal: 10,
    textAlign: 'center',
  },
  expandedTitle: {
    flex: 0,
    width: '100%',
    marginHorizontal: 0,
    textAlign: 'left',
    fontSize: 23,
    lineHeight: 30,
  },
  narrowTitle: { fontSize: 20, lineHeight: 27 },
  // Drawn nowhere but still read as the screen's heading.
  hiddenTitle: {
    position: 'absolute',
    width: 1,
    height: 1,
    overflow: 'hidden',
    color: 'transparent',
  },
  pressed: { opacity: 0.65 },
});
