import { Platform, type KeyDownEvent } from 'react-native';

/**
 * The web half of a Pressable with the switch role. RN Web drops
 * `accessibilityState.checked`, so `aria-checked` states the value. RN Web
 * already handles Enter, but a switch must also toggle on Space without
 * scrolling the page.
 */
export function webSwitchProps(checked: boolean, toggle: () => void) {
  return {
    'aria-checked': checked,
    ...(Platform.OS === 'web'
      ? {
          onKeyDown: (event: KeyDownEvent) => {
            if (
              event.nativeEvent.key === ' ' ||
              event.nativeEvent.key === 'Spacebar'
            ) {
              event.preventDefault();
              toggle();
            }
          },
        }
      : {}),
  };
}
