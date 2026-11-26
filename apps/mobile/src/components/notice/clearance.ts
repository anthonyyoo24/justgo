import { useEffect, useState, useSyncExternalStore } from 'react';
import { useWindowDimensions, type ViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

// Notices float at the bottom of the window. Bottom chrome (the tab bar, a
// screen's Save or Done buttons) reports how much of the window's bottom it
// covers, and a notice sits just above the highest report. A report stays
// while its owner is mounted, so a screen kept under a pushed one can only
// lift a notice, never let it cover a control.
const gap = 14;
const spaces = new Map<object, number>();
const listeners = new Set<() => void>();
let highest = 0;
function report(owner: object, space: number | null) {
  if (space === null) spaces.delete(owner);
  else spaces.set(owner, space);
  const next = Math.max(0, ...spaces.values());
  if (next === highest) return;
  highest = next;
  for (const listener of listeners) listener();
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Keeps `space` points at the window's bottom clear of notices while mounted. */
export function useNoticeSpace(space: number) {
  useEffect(() => {
    const owner = {};
    report(owner, space);
    return () => report(owner, null);
  }, [space]);
}

/**
 * Keeps notices above a bottom control: pass `setAnchor` as `ref`, and `onLayout`, to the
 * view that holds the screen's bottom buttons. Turn it off while a screen
 * stays mounted under another one or behind another tab.
 */
export function useNoticeAnchor(enabled = true) {
  const [node, setAnchor] = useState<ViewInstance | null>(null);
  const [owner] = useState(() => ({}));
  const { height } = useWindowDimensions();
  useEffect(() => () => report(owner, null), [owner]);
  // The node arrives in a state update, so the first layout may run before
  // it does: measure once it lands, and again on each later layout.
  const onLayout = () => {
    if (!enabled) return report(owner, null);
    node?.measureInWindow((_x, y) => {
      const space = height - y;
      if (Number.isFinite(space) && space > 0 && space < height)
        report(owner, space);
    });
  };
  useEffect(onLayout, [node, height, owner, enabled]);
  return { setAnchor, onLayout };
}

/** The distance from the window's bottom edge to a notice's bottom edge. */
export function useNoticeBottom() {
  const insets = useSafeAreaInsets();
  const space = useSyncExternalStore(subscribe, () => highest);
  return space > 0 ? space + gap : insets.bottom + 16;
}
