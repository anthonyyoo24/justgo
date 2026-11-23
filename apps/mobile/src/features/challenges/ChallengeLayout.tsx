import type { PropsWithChildren, ReactNode } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { ScreenHeader } from '../../components/ScreenHeader';
import { useTheme } from '../../platform/appearance/appearance';
import { challengeScale } from './challenge-design';
import { Ground, useSvgId } from './success/scene';

/**
 * Lay out the challenge header and content with caller-controlled safe-area edges.
 * Pass an empty edge list when the parent already owns all inset padding.
 * A `header` replaces the shared title row.
 */
export function ChallengeLayout({
  title,
  children,
  insetTop = true,
  safeAreaEdges,
  fillContent = false,
  showSettings = true,
  header,
}: PropsWithChildren<{
  title: string;
  insetTop?: boolean;
  safeAreaEdges?: readonly Edge[];
  fillContent?: boolean;
  showSettings?: boolean;
  header?: ReactNode;
}>) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  const scale = challengeScale(width);
  const groundId = useSvgId('challenge-ground');
  return (
    <SafeAreaView
      testID="challenge-screen-surface"
      style={[styles.safe, { backgroundColor: colors.background }]}
      edges={
        safeAreaEdges ??
        (insetTop ? ['top', 'left', 'right'] : ['left', 'right'])
      }
    >
      <Ground
        id={groundId}
        gradient={colors.backgroundGradient}
        glow={colors.backgroundGlow}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            styles.content,
            fillContent && styles.fillContent,
            { paddingHorizontal: 14 * scale },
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
    paddingBottom: 16,
    gap: 12,
  },
  fillContent: { flexGrow: 1, paddingBottom: 0 },
});
