import type { PropsWithChildren, ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Ground } from '../../components/Ground';
import { useTheme } from '../../platform/appearance/appearance';
import { challengeScale } from './challenge-design';

/**
 * Lay out the challenge header and content with caller-controlled safe-area edges.
 * Pass an empty edge list when the parent already owns all inset padding.
 * A `header` replaces the shared title row. Pass `ground={false}` when the
 * parent paints the ground under its own inset padding. `bottomSpace` keeps
 * the content clear of something that floats over the bottom, such as the tab
 * bar.
 */
export function ChallengeLayout({
  title,
  children,
  insetTop = true,
  safeAreaEdges,
  fillContent = false,
  showSettings = true,
  header,
  ground = true,
  bottomSpace = 0,
}: PropsWithChildren<{
  title: string;
  insetTop?: boolean;
  safeAreaEdges?: readonly Edge[];
  fillContent?: boolean;
  showSettings?: boolean;
  header?: ReactNode;
  ground?: boolean;
  bottomSpace?: number;
}>) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const scale = challengeScale(width);
  return (
    <SafeAreaView
      testID="challenge-screen-surface"
      style={[styles.safe, ground && { backgroundColor: colors.background }]}
      edges={
        safeAreaEdges ??
        (insetTop ? ['top', 'left', 'right'] : ['left', 'right'])
      }
    >
      {ground && <Ground />}
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View
          testID="challenge-screen-content"
          style={[
            styles.content,
            fillContent && styles.fillContent,
            {
              paddingHorizontal: 14 * scale,
              paddingBottom: (fillContent ? 0 : 16) + bottomSpace,
            },
          ]}
        >
          {header ?? (
            <ScreenHeader
              title={title}
              scale={scale}
              showSettings={showSettings}
            />
          )}
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  safe: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center' },
  content: {
    width: '100%',
    maxWidth: 384,
    paddingTop: 4,
    gap: 12,
  },
  fillContent: { flexGrow: 1 },
});
