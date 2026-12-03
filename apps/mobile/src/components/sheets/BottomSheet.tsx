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
import {
  useSheetMotion,
  type SheetSwipe,
} from '../../platform/modals/useSheetMotion';
import { useReduceMotion } from '../../platform/motion/motion';
import { fontFamilies } from '../../theme/tokens';
import { SheetMaterial, sheetRadius } from './SheetMaterial';
import { createSwipeSpeed, isFastSwipe } from './swipe-speed';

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
    closeFromSwipe: slideFromSwipe,
    isClosing,
    backdropVisible,
  } = useSheetMotion(true, props.onClose, reduceMotion);
  // The keyboard leaves with the sheet, so no closing sheet keeps it up.
  const close = useCallback(() => {
    if (isClosing()) return;
    Keyboard.dismiss();
    slideAway();
  }, [isClosing, slideAway]);
  const closeFromSwipe = useCallback(
    (swipe: SheetSwipe) => {
      if (isClosing()) return;
      Keyboard.dismiss();
      slideFromSwipe(swipe);
    },
    [isClosing, slideFromSwipe],
  );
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
          closeFromSwipe={closeFromSwipe}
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
  closeFromSwipe,
  isClosing,
  reduceMotion,
  bottomInset,
}: Props & {
  testID: string;
  offset: Animated.Value;
  onLayout: () => void;
  close: () => void;
  closeFromSwipe: (swipe: SheetSwipe) => void;
  isClosing: () => boolean;
  reduceMotion: boolean;
  bottomInset: number;
}) {
  const surface = useRef<ViewInstance>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const viewport = useRef(0);
  const height = useRef(0);
  const [keyboardShown, setKeyboardShown] = useState(false);
  const { colors } = useTheme();
  const sheet = colors.bottomSheet;
  useModalIsolation(surface);
  const { attach, grabberHandlers, headerHandlers } = useDragToClose(
    offset,
    closeFromSwipe,
    isClosing,
    reduceMotion,
    height,
  );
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
      onLayout={(event) => {
        height.current = event.nativeEvent.layout.height;
        onLayout();
      }}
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
        {/*
         * The keyboard leaves the panel only the space above it, which can be
         * shorter than the content (the log sheet's chips wrap to three rows).
         * The content then shrinks into that space and scrolls to its end, so
         * the sheet's last button rises above the keyboard. Taps reach the
         * content while the keyboard is up, and a tap on its empty area lowers
         * the keyboard. A drag does not lower it: the scrim and the sheet's
         * close do. The content never bounces.
         */}
        <ScrollView
          ref={scroll}
          testID={`${testID}-scroll`}
          style={styles.scroll}
          keyboardShouldPersistTaps="handled"
          alwaysBounceVertical={false}
          bounces={false}
          overScrollMode="never"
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
              {
                paddingBottom: keyboardShown ? 16 : Math.max(34, bottomInset),
              },
            ]}
          >
            {/*
             * The title and subtitle drag the sheet like the grabber. Their
             * band spans the sheet's width and meets the grabber's strip, so
             * no gap around them misses a drag: on the owner's phone drags
             * that landed between the grabber and the title or beside the
             * title did nothing (2026-12-02). The rest of the content never
             * drags.
             */}
            <View
              testID={`${testID}-header`}
              style={styles.header}
              {...headerHandlers}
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
            </View>
            {typeof children === 'function' ? children({ close }) : children}
          </View>
        </ScrollView>
      </View>
    </Animated.View>
  );
}

/** A drag down past this share of the sheet's height closes it. */
const dragCloseShare = 0.4;
/** The least drag that closes a sheet, however short the sheet is. */
const dragCloseMinimum = 120;
const dragStart = 6;

/**
 * True when a slow drag released here closes a sheet this tall rather than
 * settling it back. A drag of 80 closed it too easily on the phone. A fast
 * swipe closes it through `isFastSwipe`, which measures the finger's own
 * speed, since the phone's release speed made short drags pass for flicks.
 */
export function releaseCloses(dy: number, sheetHeight: number) {
  return dy >= Math.max(dragCloseMinimum, sheetHeight * dragCloseShare);
}

/**
 * The grabber's strip and the title and subtitle under it drag the sheet. Each
 * takes a touch as it lands, because on a phone a drag that no view claimed
 * then never reached a move claim. The sheet follows the finger down, a drag
 * past 40% of its height or a fast swipe down closes it, and a shorter, slower
 * one settles it back (at once with Reduce Motion). The slide away starts at
 * the finger's speed, so a swipe and the close read as one motion. A tap there
 * changes nothing. Once the sheet is closing, a drag does nothing, so the
 * slide away always finishes and calls `onClose`.
 */
function useDragToClose(
  offset: Animated.Value,
  close: (swipe: SheetSwipe) => void,
  isClosing: () => boolean,
  reduceMotion: boolean,
  height: RefObject<number>,
) {
  const latest = useRef({ close, isClosing, reduceMotion, height });
  useLayoutEffect(() => {
    latest.current = { close, isClosing, reduceMotion, height };
  }, [close, isClosing, reduceMotion, height]);
  // Built once the view mounts, so each responder keeps a drag's state.
  const [responders, setResponders] = useState<{
    grabber: PanResponderInstance;
    header: PanResponderInstance;
  } | null>(null);
  const attach = useCallback(
    (view: ViewInstance | null) => {
      if (view)
        setResponders(
          (made) =>
            made ?? {
              grabber: dragResponder(offset, latest),
              header: dragResponder(offset, latest),
            },
        );
    },
    [offset],
  );
  return {
    attach,
    grabberHandlers: responders?.grabber.panHandlers ?? {},
    headerHandlers: responders?.header.panHandlers ?? {},
  };
}

function dragResponder(
  offset: Animated.Value,
  latest: RefObject<{
    close: (swipe: SheetSwipe) => void;
    isClosing: () => boolean;
    reduceMotion: boolean;
    height: RefObject<number>;
  }>,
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
    !closing() && dy > dragStart && dy > Math.abs(dx);
  const swipe = createSwipeSpeed();
  return PanResponder.create({
    onStartShouldSetPanResponder: () => !closing(),
    onMoveShouldSetPanResponder: (_event, { dx, dy }) => downward(dx, dy),
    onMoveShouldSetPanResponderCapture: (_event, { dx, dy }) =>
      downward(dx, dy),
    onPanResponderGrant: () => {
      swipe.reset();
      swipe.track(0);
      if (!closing()) offset.stopAnimation();
    },
    onPanResponderMove: (_event, { dy }) => {
      swipe.track(dy);
      if (!closing()) offset.setValue(Math.max(0, dy));
    },
    onPanResponderRelease: (_event, { dy }) => {
      if (closing()) return;
      swipe.track(dy);
      const speed = swipe.speed();
      if (
        isFastSwipe(dy, speed) ||
        releaseCloses(dy, latest.current.height.current)
      )
        latest.current.close({ from: dy, speed: swipe.releaseSpeed() });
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
  content: { paddingHorizontal: 24 },
  // The content's side padding moves inside the header, so its band is full width.
  header: { paddingTop: 18, marginHorizontal: -24, paddingHorizontal: 24 },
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
