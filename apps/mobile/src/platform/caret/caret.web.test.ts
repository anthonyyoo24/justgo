import { caretStyle as nativeCaretStyle } from './caret';
import { caretStyle } from './caret.web';

it('paints the web caret with the CSS caret-color', () => {
  expect(caretStyle('#C8603F')).toEqual({ caretColor: '#C8603F' });
});

it('leaves the native caret to selectionColor', () => {
  expect(nativeCaretStyle('#C8603F')).toBeUndefined();
});
