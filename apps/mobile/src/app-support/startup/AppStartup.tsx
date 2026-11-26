import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { useActivityState, useIdentity } from '../providers/AppProvider';
import { useMotionPreferences } from '../../platform/motion/motion';
import { useHapticPreferences } from '../../platform/haptics/haptics';
import { useAppearancePreferences } from '../../platform/appearance/appearance';
import { colors } from '../../theme/tokens';
import { AppLoadingScreen } from '../loading/AppLoadingScreen';
import { hideNativeSplash } from './native-splash';

type Handoff = 'native' | 'loading' | 'done';

/**
 * Holds the native splash until the app is ready. Once the theme and motion
 * preferences have loaded (`presentable`), a launch that is still waiting
 * swaps the native splash for the looping GO mark, which finishes its cycle
 * on the whole mark before it uncovers the app. Also wraps fatal startup
 * errors, which must remain visible outside providers.
 */
export function StartupSurface({
  ready,
  presentable = false,
  children,
}: PropsWithChildren<{ ready: boolean; presentable?: boolean }>) {
  const [laidOut, setLaidOut] = useState(false);
  const [handoff, setHandoff] = useState<Handoff>('native');
  const released = useRef(false);
  const release = useCallback(() => {
    if (released.current) return;
    released.current = true;
    hideNativeSplash();
  }, []);
  // The first laid-out frame picks the hand-off, and it only moves forward.
  if (Platform.OS !== 'web' && laidOut && handoff === 'native') {
    if (ready) setHandoff('done');
    else if (presentable) setHandoff('loading');
  }
  useEffect(() => {
    if (handoff === 'done') release();
  }, [handoff, release]);
  const finish = useCallback(() => setHandoff('done'), []);

  if (Platform.OS === 'web') return <>{children}</>;
  return (
    <View
      testID="native-startup-surface"
      onLayout={() => setLaidOut(true)}
      style={styles.surface}
    >
      {children}
      {handoff === 'loading' ? (
        <View
          testID="startup-loading"
          accessibilityViewIsModal
          onLayout={release}
          style={StyleSheet.absoluteFill}
        >
          <AppLoadingScreen finishing={ready} onFinished={finish} />
        </View>
      ) : null}
    </View>
  );
}

/** A native launch waits for local providers, independently of server admission. */
export function AppStartup({ children }: PropsWithChildren) {
  const identity = useIdentity();
  const { repository, state } = useActivityState();
  const motion = useMotionPreferences();
  const haptics = useHapticPreferences();
  const appearance = useAppearancePreferences();
  const collection =
    identity.needsWelcome || identity.deletionStatus
      ? null
      : 'collectionId' in identity && typeof identity.collectionId === 'string'
        ? identity.collectionId
        : (identity.account?.userId ?? null);
  // Failed local reads must expose the app's recovery UI, rather than trap it
  // behind the native splash. No account's old repository can satisfy readiness.
  const journalReady =
    !collection ||
    (repository?.accountId === collection &&
      (!!state?.ready || !!state?.hydrationError));
  const ready =
    identity.initialized &&
    journalReady &&
    !motion.loading &&
    !haptics.loading &&
    !appearance.loading;
  return (
    <StartupSurface
      ready={ready}
      presentable={!motion.loading && !appearance.loading}
    >
      {children}
    </StartupSurface>
  );
}

const styles = StyleSheet.create({
  surface: { flex: 1, backgroundColor: colors.cream },
});
