import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScaledText as Text } from '../typography/ScaledText';
import { useTheme } from '../../platform/appearance/appearance';
import { useModalIsolation } from '../../platform/modals/useModalIsolation';
import { useSheetMotion } from '../../platform/modals/useSheetMotion';
import { useReduceMotion } from '../../platform/motion/motion';
import { fontFamilies } from '../../theme/tokens';
import { SheetMaterial, sheetRadius } from './SheetMaterial';

export type BottomSheetControls = {
  /** Slides the sheet away, then calls `onClose`. */
  close: () => void;
};

type Props = {
  title: string;
  subtitle?: string;
  /** The dialog's name, when it differs from the title (VP2: "Choose a place"). */
  accessibilityLabel?: string;
  /** Called once the sheet has left the screen. Unmount the sheet then. */
  onClose: () => void;
  children?: ReactNode | ((sheet: BottomSheetControls) => ReactNode);
  testID?: string;
};

/**
 * The boards' bottom sheet (W1S1L-VP2, Flow-O2-Sheet-phso): a scrim, then a
 * sheet with a rounded top, a grabber, a centered title and subtitle, and the
 * caller's content. Mount it to open it. A scrim tap, Escape, Android back
 * and the VoiceOver escape gesture close it.
 */
export function BottomSheet(props: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  const {
    offset,
    open,
    close: slideAway,
    backdropVisible,
  } = useSheetMotion(true, props.onClose, reduceMotion);
  // The keyboard leaves with the sheet, so no closing sheet keeps it up.
  const close = useCallback(() => {
    Keyboard.dismiss();
    slideAway();
  }, [slideAway]);
  const testID = props.testID ?? 'bottom-sheet';
  return (
    <Modal
      visible
      transparent
      presentationStyle="overFullScreen"
      animationType="none"
      onShow={open}
      onRequestClose={close}
      statusBarTranslucent
    >
      <KeyboardAvoidingView
        style={[styles.root, { paddingTop: insets.top }]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          testID={`${testID}-scrim`}
          accessible={false}
          importantForAccessibility="no-hide-descendants"
          onPress={close}
          style={[
            styles.scrim,
            {
              backgroundColor: backdropVisible
                ? colors.bottomSheet.scrim
                : 'transparent',
            },
          ]}
        />
        <SheetPanel
          {...props}
          testID={testID}
          reduceMotion={reduceMotion}
          offset={offset}
          onLayout={open}
          close={close}
          bottomInset={insets.bottom}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SheetPanel({
  title,
  subtitle,
  accessibilityLabel,
  children,
  testID,
  reduceMotion,
  offset,
  onLayout,
  close,
  bottomInset,
}: Props & {
  testID: string;
  reduceMotion: boolean;
  offset: Animated.Value;
  onLayout: () => void;
  close: () => void;
  bottomInset: number;
}) {
  const surface = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef(0);
  const [keyboardShown, setKeyboardShown] = useState(false);
  const { colors } = useTheme();
  const sheet = colors.bottomSheet;
  useModalIsolation(surface);
  useEffect(() => {
    const shown = () => setKeyboardShown(true);
    const hidden = () => setKeyboardShown(false);
    const subscriptions = [
      Keyboard.addListener('keyboardWillShow', shown),
      // iOS animates the sheet's frame with the keyboard, so a scroll from the
      // first layout still sees the old height and stays put. Once the
      // keyboard has opened, the frame has settled and the end can scroll up.
      Keyboard.addListener('keyboardDidShow', () => {
        shown();
        scroll.current?.scrollToEnd({ animated: !reduceMotion });
      }),
      Keyboard.addListener('keyboardWillHide', hidden),
      Keyboard.addListener('keyboardDidHide', hidden),
    ];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, [reduceMotion]);
  return (
    <Animated.View
      ref={surface}
      testID={testID}
      role="dialog"
      aria-modal
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityViewIsModal
      onLayout={onLayout}
      onAccessibilityEscape={close}
      style={[
        styles.panel,
        {
          backgroundColor: sheet.fill[1],
          boxShadow: sheet.shadow,
          transform: [{ translateY: offset }],
        },
      ]}
    >
      <SheetMaterial fill={sheet.fill} glow={sheet.glow} testID={testID} />
      {/* The edge draws over the panel so it adds no layout height. */}
      <View
        testID={`${testID}-edge`}
        pointerEvents="none"
        style={[
          styles.edge,
          { borderColor: sheet.edge, borderTopWidth: sheet.edgeWidth },
        ]}
      />
      <View
        testID={`${testID}-grabber`}
        aria-hidden
        style={[styles.grabber, { backgroundColor: sheet.grabber }]}
      />
      {/*
       * The keyboard leaves the panel only the space above it, which can be
       * shorter than the content (the log sheet's chips wrap to three rows).
       * The content then shrinks into that space and scrolls to its end, so
       * the sheet's last button rises above the keyboard. Taps reach the
       * content while the keyboard is up, and a tap on its empty area lowers
       * the keyboard. A drag down on it lowers the keyboard too, following
       * the finger on iOS as Messages does. Android has no interactive mode.
       * Web has no software keyboard and its on-drag fires on any scroll, the
       * scroll to the end included, so there the field keeps its focus.
       * While the keyboard is up the content always takes a drag, even when
       * it fits, so the keyboard can always be lowered.
       */}
      <ScrollView
        ref={scroll}
        testID={`${testID}-scroll`}
        style={styles.scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={keyboardDismissMode()}
        alwaysBounceVertical={keyboardShown}
        onLayout={(event) => {
          const height = event.nativeEvent.layout.height;
          if (height < viewport.current)
            scroll.current?.scrollToEnd({ animated: !reduceMotion });
          viewport.current = height;
        }}
      >
        {/*
         * The boards keep 34 below the content, which a home indicator fills.
         * The keyboard covers the indicator, so only a small gap stays then.
         */}
        <View
          testID={`${testID}-content`}
          style={[
            styles.content,
            { paddingBottom: keyboardShown ? 16 : Math.max(34, bottomInset) },
          ]}
        >
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: sheet.title }]}
          >
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: sheet.subtitle }]}>
              {subtitle}
            </Text>
          ) : null}
          {typeof children === 'function' ? children({ close }) : children}
        </View>
      </ScrollView>
    </Animated.View>
  );
}

function keyboardDismissMode() {
  if (Platform.OS === 'ios') return 'interactive';
  return Platform.OS === 'android' ? 'on-drag' : 'none';
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  scrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  panel: {
    borderTopLeftRadius: sheetRadius,
    borderTopRightRadius: sheetRadius,
    maxHeight: '100%',
  },
  edge: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: sheetRadius,
    borderTopLeftRadius: sheetRadius,
    borderTopRightRadius: sheetRadius,
  },
  grabber: {
    alignSelf: 'center',
    marginTop: 10,
    width: 40,
    height: 5,
    borderRadius: 9,
  },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { paddingTop: 18, paddingHorizontal: 24 },
  title: {
    fontFamily: fontFamilies.display,
    fontSize: 22,
    lineHeight: 26.4,
    fontWeight: '700',
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fontFamilies.medium,
    fontSize: 13.5,
    lineHeight: 18.9,
    textAlign: 'center',
    marginTop: 8,
  },
});
