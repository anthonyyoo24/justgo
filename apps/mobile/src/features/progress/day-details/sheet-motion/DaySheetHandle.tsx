import { useCallback } from 'react';
import { StyleSheet, View, type ViewInstance } from 'react-native';
import { useTheme } from '../../../../platform/appearance/appearance';
import type { useDaySheetDrag } from './useDaySheetDrag';

type Controls = Pick<
  ReturnType<typeof useDaySheetDrag>,
  | 'panHandlers'
  | 'attachHandle'
  | 'expanded'
  | 'canExpand'
  | 'toggle'
  | 'preparePress'
  | 'expand'
  | 'collapse'
>;

export function DaySheetHandle({ controls }: { controls: Controls }) {
  const { colors } = useTheme();
  const attach = controls.attachHandle;
  const handleRef = useCallback(
    (view: ViewInstance | null) => attach(view),
    [attach],
  );
  return (
    <View ref={handleRef} {...controls.panHandlers} testID="day-sheet-handle">
      <View
        accessibilityRole={controls.canExpand ? 'adjustable' : undefined}
        accessibilityLabel={
          controls.canExpand ? 'Resize day details' : undefined
        }
        accessibilityHint={
          controls.canExpand
            ? 'Activate to expand or shrink. Drag to adjust height.'
            : undefined
        }
        accessibilityState={{ expanded: controls.expanded }}
        accessibilityValue={{
          min: 0,
          max: 1,
          now: controls.expanded ? 1 : 0,
          text: controls.expanded ? 'Expanded' : 'Compact',
        }}
        aria-expanded={controls.canExpand ? controls.expanded : undefined}
        accessibilityActions={[
          { name: 'increment', label: 'Expand day details' },
          { name: 'decrement', label: 'Shrink day details' },
          { name: 'activate', label: 'Resize day details' },
        ]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'increment') controls.expand();
          else if (nativeEvent.actionName === 'decrement') controls.collapse();
          else if (nativeEvent.actionName === 'activate') {
            controls.preparePress();
            controls.toggle();
          }
        }}
        accessible={controls.canExpand}
        focusable={controls.canExpand}
        style={styles.touchArea}
      >
        <View
          testID="day-sheet-grabber"
          style={[
            styles.grabber,
            { backgroundColor: colors.groundSheet.grabber },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  touchArea: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'flex-start',
    // Board D2 sets the grabber 10 below the sheet's 1 top edge.
    paddingTop: 11,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 2.5,
  },
});
