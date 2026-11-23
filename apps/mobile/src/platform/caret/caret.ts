import type { TextStyle } from 'react-native';

/**
 * A TextInput's caret color on native comes from its `selectionColor` prop,
 * so native adds no style.
 */
export function caretStyle(color: string): TextStyle | undefined {
  void color;
  return undefined;
}
