import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ReminderAskScreen } from './ReminderAskScreen';

jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('../../platform/toast/Toast', () => ({
  showMessageToast: jest.fn(),
}));

function deferred() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function renderScreen(
  requestPermission: () => Promise<unknown>,
  onBack?: () => void,
) {
  const onContinue = jest.fn();
  const onRestore = jest.fn();
  await render(
    <ReminderAskScreen
      requestPermission={requestPermission}
      onContinue={onContinue}
      onRestore={onRestore}
      onBack={onBack}
    />,
  );
  return { onContinue, onRestore };
}

const continueButton = () =>
  screen.getByRole('button', { name: 'Continue for FREE' });

it('asks for the reminder, waits for the answer, then continues', async () => {
  const answer = deferred();
  const requestPermission = jest.fn(() => answer.promise);
  const { onContinue } = await renderScreen(requestPermission);
  expect(
    screen.getByRole('header', {
      name: 'We’ll send you\na reminder before your\nfree trial ends',
    }),
  ).toBeTruthy();

  await fireEvent.press(continueButton());
  expect(requestPermission).toHaveBeenCalledTimes(1);
  expect(continueButton()).toBeDisabled();
  await fireEvent.press(continueButton());
  expect(requestPermission).toHaveBeenCalledTimes(1);
  expect(onContinue).not.toHaveBeenCalled();

  await act(async () => {
    answer.resolve();
    await answer.promise;
  });
  expect(onContinue).toHaveBeenCalledTimes(1);
  expect(continueButton()).toBeEnabled();
});

it('continues the trial when the permission ask fails', async () => {
  const answer = deferred();
  const { onContinue } = await renderScreen(() => answer.promise);
  await fireEvent.press(continueButton());
  await act(async () => {
    answer.reject(new Error('synthetic notification failure'));
    await answer.promise.catch(() => undefined);
  });
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('restores and goes back through its callbacks', async () => {
  const onBack = jest.fn();
  const { onRestore } = await renderScreen(() => Promise.resolve(), onBack);
  await fireEvent.press(screen.getByRole('button', { name: 'Restore' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(onRestore).toHaveBeenCalledTimes(1);
  expect(onBack).toHaveBeenCalledTimes(1);
});

it('shows no Back button without somewhere to go back to', async () => {
  await renderScreen(() => Promise.resolve());
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
});
