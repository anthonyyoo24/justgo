import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  Animated,
  Easing,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type PanResponderInstance,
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
  /** The title's color, when a sheet's own board differs from the theme's. */
  titleColor?: string;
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
 * caller's content. Mount it to open it. A scrim tap, a drag down, Escape,
 * Android back and the VoiceOver escape gesture close it.
 */
export function BottomSheet(props: Props) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { colors } = useTheme();
  const {
    offset,
    open,
    close: slideAway,
    isClosing,
    backdropVisible,
  } = useSheetMotion(true, props.onClose, reduceMotion);
  // The keyboard leaves with the sheet, so no closing sheet keeps it up.
  const close = useCallback(() => {
    if (isClosing()) return;
    Keyboard.dismiss();
    slideAway();
  }, [isClosing, slideAway]);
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
          offset={offset}
          onLayout={open}
          close={close}
          isClosing={isClosing}
          reduceMotion={reduceMotion}
          bottomInset={insets.bottom}
        />
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SheetPanel({
  title,
  subtitle,
  titleColor,
  accessibilityLabel,
  children,
  testID,
  offset,
  onLayout,
  close,
  isClosing,
  reduceMotion,
  bottomInset,
}: Props & {
  testID: string;
  offset: Animated.Value;
  onLayout: () => void;
  close: () => void;
  isClosing: () => boolean;
  reduceMotion: boolean;
  bottomInset: number;
}) {
  const surface = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef(0);
  const [keyboardShown, setKeyboardShown] = useState(false);
  const { colors } = useTheme();
  const sheet = colors.bottomSheet;
  useModalIsolation(surface);
  const {
    attach,
    grabberHandlers,
    contentHandlers,
    onScroll,
    onContentSizeChange,
    onViewportChange,
  } = useDragToClose(offset, close, isClosing, reduceMotion);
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
      {/* The drag sits inside the dialog so its escape stays its own. */}
      <View ref={attach} style={styles.drag}>
        {/* The strip around the grabber drags the sheet however far the content is scrolled. */}
        <View testID={`${testID}-handle`} {...grabberHandlers}>
          <View
            testID={`${testID}-grabber`}
            aria-hidden
            style={[styles.grabber, { backgroundColor: sheet.grabber }]}
          />
        </View>
        <View style={styles.drag} {...contentHandlers}>
          {/*
           * The keyboard leaves the panel only the space above it, which can be
           * shorter than the content (the log sheet's chips wrap to three rows).
           * The content then shrinks into that space and scrolls to its end, so
           * the sheet's last button rises above the keyboard. Taps reach the
           * content while the keyboard is up, and a tap on its empty area lowers
           * the keyboard. A drag does not lower it: the scrim and the sheet's
           * close do. The content never bounces, so a drag down from its top
           * moves the sheet rather than the content.
           */}
          <ScrollView
            ref={scroll}
            testID={`${testID}-scroll`}
            style={styles.scroll}
            keyboardShouldPersistTaps="handled"
            alwaysBounceVertical={false}
            bounces={false}
            overScrollMode="never"
            scrollEventThrottle={16}
            onScroll={onScroll}
            onContentSizeChange={onContentSizeChange}
            onLayout={(event) => {
              const height = event.nativeEvent.layout.height;
              onViewportChange(height);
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
                {
                  paddingBottom: keyboardShown ? 16 : Math.max(34, bottomInset),
                },
              ]}
            >
              <Text
                accessibilityRole="header"
                style={[styles.title, { color: titleColor ?? sheet.title }]}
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
        </View>
      </View>
    </Animated.View>
  );
}

/** A drag down this far, or a downward flick, closes the sheet. */
export const dragCloseDistance = 80;
const flickSpeed = 0.5;
// A quick nudge shorter than this settles back, so only a real flick closes.
const flickDistance = 24;
const dragStart = 6;

/** True when a release at this drag closes the sheet rather than settling it back. */
export function releaseCloses(dy: number, vy: number) {
  return dy >= dragCloseDistance || (dy >= flickDistance && vy >= flickSpeed);
}

/**
 * The sheet follows a downward drag that starts anywhere on it, so a tap on
 * its content still reaches the content. A long enough drag or a flick
 * closes it, and a short one settles it back (at once with Reduce Motion).
 * On the content, a drag that starts while it is scrolled down scrolls it
 * instead, and the sheet stays where it is for the whole drag. The grabber's
 * strip always drags the sheet. Once the sheet is
 * closing, a drag does nothing, so the slide away always finishes and calls
 * `onClose`.
 */
function useDragToClose(
  offset: Animated.Value,
  close: () => void,
  isClosing: () => boolean,
  reduceMotion: boolean,
) {
  const latest = useRef({ close, isClosing, reduceMotion });
  // How far the content is scrolled, whether the touch began at its top, and
  // the content's and viewport's heights, which say whether it can scroll.
  const scroll = useRef<ContentScroll>({
    y: 0,
    startedAtTop: true,
    content: 0,
    viewport: 0,
  });
  const onScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scroll.current.y = event.nativeEvent.contentOffset.y;
    },
    [],
  );
  const onContentSizeChange = useCallback((_width: number, height: number) => {
    scroll.current.content = height;
  }, []);
  const onViewportChange = useCallback((height: number) => {
    scroll.current.viewport = height;
  }, []);
  useLayoutEffect(() => {
    latest.current = { close, isClosing, reduceMotion };
  }, [close, isClosing, reduceMotion]);
  // Built once the view mounts, so each responder keeps a drag's state.
  const [responders, setResponders] = useState<{
    grabber: PanResponderInstance;
    content: PanResponderInstance;
  } | null>(null);
  const attach = useCallback(
    (view: ViewInstance | null) => {
      if (view)
        setResponders(
          (made) =>
            made ?? {
              grabber: dragResponder(offset, latest, null),
              content: dragResponder(offset, latest, scroll),
            },
        );
    },
    [offset],
  );
  return {
    attach,
    grabberHandlers: responders?.grabber.panHandlers ?? {},
    contentHandlers: responders?.content.panHandlers ?? {},
    onScroll,
    onContentSizeChange,
    onViewportChange,
  };
}

type ContentScroll = {
  y: number;
  startedAtTop: boolean;
  content: number;
  viewport: number;
};

function dragResponder(
  offset: Animated.Value,
  latest: RefObject<{
    close: () => void;
    isClosing: () => boolean;
    reduceMotion: boolean;
  }>,
  /** The content's scroll, or null for the grabber, which ignores it. */
  scroll: RefObject<ContentScroll> | null,
) {
  const closing = () => latest.current.isClosing();
  const settle = () => {
    if (closing()) return;
    if (latest.current.reduceMotion) {
      offset.setValue(0);
      return;
    }
    Animated.timing(offset, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };
  const downward = (dx: number, dy: number) =>
    !closing() &&
    (scroll?.current.startedAtTop ?? true) &&
    dy > dragStart &&
    dy > Math.abs(dx);
  return PanResponder.create({
    // Claims no touch: it only notes whether this one began with the content
    // at its top, so a scroll that reaches the top never turns into a drag.
    onStartShouldSetPanResponderCapture: () => {
      if (scroll) scroll.current.startedAtTop = scroll.current.y <= 0;
      return false;
    },
    // On a phone, a drag that no view claimed as the finger landed never
    // reaches a move claim, so the sheet takes a touch as it lands. Buttons,
    // chips and fields sit deeper and claim their own touches first. Content
    // that can scroll keeps its touches for the scroll.
    onStartShouldSetPanResponder: () =>
      !closing() &&
      (!scroll ||
        (scroll.current.y <= 0 &&
          scroll.current.content <= scroll.current.viewport + 1)),
    onMoveShouldSetPanResponder: (_event, { dx, dy }) => downward(dx, dy),
    onMoveShouldSetPanResponderCapture: (_event, { dx, dy }) =>
      downward(dx, dy),
    onPanResponderGrant: () => {
      if (!closing()) offset.stopAnimation();
    },
    onPanResponderMove: (_event, { dy }) => {
      if (!closing()) offset.setValue(Math.max(0, dy));
    },
    onPanResponderRelease: (_event, { dy, vy }) => {
      if (closing()) return;
      if (releaseCloses(dy, vy)) latest.current.close();
      else settle();
    },
    onPanResponderTerminate: settle,
    onPanResponderTerminationRequest: () => false,
  });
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
  drag: { flexShrink: 1 },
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
