let mockReduceMotion = false;
jest.mock('../motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
beforeEach(() => {
  mockReduceMotion = false;
  jest.clearAllMocks();
});
import { render, screen } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { AccessibilityInfo } from 'react-native';
import { Toaster, toast } from 'sonner-native';
import { useNoticeSpace } from '../../components/notice/clearance';
import {
  ToastHost,
  showRecoveryToast,
  dismissActivityToasts,
  showMessageToast,
} from './Toast';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 20, left: 0, right: 0 }),
}));
jest.mock('sonner-native', () => ({
  Toaster: jest.fn(() => null),
  toast: { custom: jest.fn(), dismiss: jest.fn() },
}));
function TabBarSpace() {
  useNoticeSpace(94);
  return null;
}
function lastToast() {
  return jest.mocked(toast.custom).mock.calls.at(-1)!;
}
it('sits at the bottom above the safe area, with scalable text and the modal host', async () => {
  await render(<ToastHost channel="activity-sheet" />);
  expect(Toaster).toHaveBeenLastCalledWith(
    expect.objectContaining({
      position: 'bottom-center',
      offset: 36,
      allowFontScaling: true,
      fullWindowOverlay: false,
      autoWiggleOnUpdate: 'never',
      swipeToDismissDirection: 'left',
    }),
    undefined,
  );
});
it('floats above the tab bar while it reports its space', async () => {
  const view = await render(
    <>
      <TabBarSpace />
      <ToastHost channel="activity" />
    </>,
  );
  expect(jest.mocked(Toaster).mock.calls.at(-1)![0].offset).toBe(108);
  await view.unmount();
});
it('shows the recovery toast as the notice card and announces it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  showRecoveryToast('activity-sheet', 'one');
  const [card, options] = lastToast();
  expect(options).toEqual({ id: 'one', toasterId: 'activity-sheet' });
  await render(card as ReactElement);
  expect(screen.getByText('Your activity is now saved.')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('Your activity is now saved.');
  dismissActivityToasts();
  expect(toast.dismiss).toHaveBeenCalled();
  announce.mockRestore();
});
it('presents link failure on the requested host as the same card and announces it', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility');
  showMessageToast('activity-sheet', 'Couldn’t open your email app.');
  const [card, options] = lastToast();
  expect(options).toEqual({ toasterId: 'activity-sheet' });
  await render(card as ReactElement);
  expect(screen.getByText('Couldn’t open your email app.')).toBeTruthy();
  expect(announce).toHaveBeenCalledWith('Couldn’t open your email app.');
  announce.mockRestore();
});

it('keeps native toast entry and exit stationary when motion is reduced', async () => {
  mockReduceMotion = true;
  await render(<ToastHost channel="activity-sheet" />);
  const options = jest.mocked(Toaster).mock.calls.at(-1)![0];
  const animation = options.animation!;
  const enter = animation.enter as () => unknown;
  const exit = animation.exit as () => unknown;
  expect(enter()).toEqual({
    initialValues: { opacity: 1 },
    animations: { opacity: 1 },
  });
  expect(exit()).toEqual(enter());
});
