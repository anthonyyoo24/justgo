let mockReduceMotion = false;
jest.mock('../motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
beforeEach(() => {
  mockReduceMotion = false;
  jest.clearAllMocks();
});
import { render, screen } from '@testing-library/react-native';
import { Toaster, toast } from 'sonner';
import { useNoticeSpace } from '../../components/notice/clearance';
import {
  ToastHost,
  showRecoveryToast,
  dismissActivityToasts,
  showMessageToast,
} from './Toast.web';
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('sonner', () => ({
  Toaster: jest.fn(() => null),
  toast: { custom: jest.fn(), dismiss: jest.fn() },
}));
function TabBarSpace() {
  useNoticeSpace(94);
  return null;
}
async function renderLastToast() {
  const [card, options] = jest.mocked(toast.custom).mock.calls.at(-1)!;
  await render(card('toast'));
  return options;
}
it('sits above the tab bar at the bottom of the web host', async () => {
  const view = await render(
    <>
      <TabBarSpace />
      <ToastHost channel="activity" />
    </>,
  );
  const offset = { bottom: 108, left: 16, right: 16 };
  expect(Toaster).toHaveBeenLastCalledWith(
    expect.objectContaining({
      id: 'activity',
      position: 'bottom-center',
      offset,
      mobileOffset: offset,
    }),
    undefined,
  );
  await view.unmount();
});
it('shows the recovery toast as the notice card with its account-scoped id', async () => {
  showRecoveryToast('activity', 'one');
  expect(await renderLastToast()).toEqual({ id: 'one', toasterId: 'activity' });
  expect(screen.getByText('Your activity is now saved.')).toBeTruthy();
  dismissActivityToasts();
  expect(toast.dismiss).toHaveBeenCalled();
});
it('presents safe link failure copy as the same card on the matching web host', async () => {
  showMessageToast('activity', 'Couldn’t open the Privacy Policy.');
  expect(await renderLastToast()).toEqual({ toasterId: 'activity' });
  expect(screen.getByText('Couldn’t open the Privacy Policy.')).toBeTruthy();
});

it('disables web toast transitions when motion is reduced', async () => {
  mockReduceMotion = true;
  await render(<ToastHost channel="activity" />);
  expect(
    jest.mocked(Toaster).mock.calls.at(-1)![0].toastOptions?.style,
  ).toMatchObject({
    transition: 'none',
    animation: 'none',
  });
});
