import type { TextStyle } from 'react-native';

/**
 * react-native-web 0.21 drops TextInput's `selectionColor`, so the web caret
 * takes the CSS `caret-color`, which React Native's style types leave out.
 */
export function caretStyle(color: string): TextStyle | undefined {
  return { caretColor: color } as TextStyle;
}
