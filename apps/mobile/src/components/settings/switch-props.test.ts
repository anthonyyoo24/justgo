import { Platform, type KeyDownEvent } from 'react-native';
import { webSwitchProps } from './switch-props';

const key = (value: string, preventDefault = jest.fn()) =>
  ({ nativeEvent: { key: value }, preventDefault }) as unknown as KeyDownEvent;

it('states the value for web and toggles once on Space without scrolling', () => {
  jest.replaceProperty(Platform, 'OS', 'web');
  const toggle = jest.fn();
  const props = webSwitchProps(false, toggle);
  expect(props['aria-checked']).toBe(false);
  expect(webSwitchProps(true, toggle)['aria-checked']).toBe(true);
  const preventDefault = jest.fn();
  props.onKeyDown?.(key('Tab', preventDefault));
  props.onKeyDown?.(key('Enter', preventDefault));
  expect(toggle).not.toHaveBeenCalled();
  props.onKeyDown?.(key(' ', preventDefault));
  props.onKeyDown?.(key('Spacebar', preventDefault));
  expect(toggle).toHaveBeenCalledTimes(2);
  expect(preventDefault).toHaveBeenCalledTimes(2);
});

it('adds no key handler on native', () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  const props = webSwitchProps(true, jest.fn());
  expect(props['aria-checked']).toBe(true);
  expect('onKeyDown' in props).toBe(false);
});
