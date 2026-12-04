import {
  act,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { OnboardingFlow } from '../OnboardingFlow';
import { onboardingStorageKey } from '../OnboardingProvider';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
let mockReduceMotion = true;
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));
jest.mock('expo-router', () => ({
  Redirect: ({ href }: { href: string }) => {
    const { Text: MockText } =
      jest.requireActual<typeof import('react-native')>('react-native');
    return <MockText>{`redirect:${href}`}</MockText>;
  },
}));

function storageWith(saved: object) {
  const data = new Map<string, string>();
  data.set(onboardingStorageKey, JSON.stringify(saved));
  return {
    data,
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

const commitmentHeader =
  'How committed are you to improving this part of your life?';

const venues = [
  'Cafe',
  'Gym',
  'Campus',
  'Streets',
  'Park',
  'Bookstore',
  'Bars & Clubs',
  'Transit',
];

it('shows the 60-day chart and moves on to the venues', async () => {
  await render(
    <OnboardingFlow storage={storageWith({ step: 'chart', answers: {} })} />,
  );
  expect(
    await screen.findByRole('header', {
      name: 'Everything can change in 60 days',
    }),
  ).toBeTruthy();
  expect(
    screen.getByRole('image', { name: /climbs from today to day 60/ }),
  ).toBeTruthy();
  expect(
    // Steps that hide behind earlier answers drop out of the count.
    screen.getByLabelText('Step 33 of 41'),
  ).toBeTruthy();

  await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
  expect(
    await screen.findByRole('header', {
      name: 'Which venues make the most sense for your daily challenges?',
    }),
  ).toBeTruthy();
});

// The board's `up` keyframe: each tag starts 12pt low and clear, and rises
// as it fades in. Reduce Motion shows it in place at once.
it.each([
  [false, { opacity: 0, translateY: 12 }],
  [true, { opacity: 1, translateY: 0 }],
])(
  'starts each chart tag lifted with Reduce Motion %s',
  async (reduceMotion, first) => {
    mockReduceMotion = reduceMotion;
    try {
      await render(
        <OnboardingFlow
          storage={storageWith({ step: 'chart', answers: {} })}
        />,
      );
      for (const label of ['Using JustGO', 'By yourself']) {
        const tag = await screen.findByTestId(`chart-tag-${label}`, {
          includeHiddenElements: true,
        });
        const style = StyleSheet.flatten(tag.props.style);
        expect({
          opacity: style.opacity,
          translateY: (style.transform as { translateY: number }[])[0]!
            .translateY,
        }).toEqual(first);
      }
    } finally {
      mockReduceMotion = true;
    }
  },
);

it('lists the eight venues and saves the picks on the phone', async () => {
  const storage = storageWith({ step: 'venues', answers: {} });
  await render(<OnboardingFlow storage={storage} />);
  await screen.findByText('Pick all that apply.');
  expect(
    screen.getAllByRole('checkbox').map((row) => row.props.accessibilityLabel),
  ).toEqual(venues);

  const next = screen.getByRole('button', { name: 'Continue' });
  expect(next).toBeDisabled();

  await fireEvent.press(screen.getByRole('checkbox', { name: 'Cafe' }));
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Transit' }));
  expect(screen.getByRole('checkbox', { name: 'Transit' })).toBeChecked();
  expect(next).toBeEnabled();

  await fireEvent.press(next);
  expect(
    await screen.findByRole('header', { name: 'What times suit you best?' }),
  ).toBeTruthy();
  const saved = JSON.parse(storage.data.get(onboardingStorageKey) ?? '{}') as {
    answers: Record<string, unknown>;
  };
  expect(saved.answers.venues).toEqual({ picks: ['cafe', 'transit'] });
});

const savedAnswers = (storage: ReturnType<typeof storageWith>) =>
  (
    JSON.parse(storage.data.get(onboardingStorageKey) ?? '{}') as {
      answers: Record<string, unknown>;
    }
  ).answers;

describe('reminder times', () => {
  const billing = process.env.EXPO_PUBLIC_BILLING_ENABLED;
  afterEach(() => {
    process.env.EXPO_PUBLIC_BILLING_ENABLED = billing;
  });

  it('suggests three times, edits one in the sheet and saves on Remind me', async () => {
    const storage = storageWith({ step: 'reminder-times', answers: {} });
    await render(<OnboardingFlow storage={storage} />);
    await screen.findByText(
      'Pick the times that fit your day. Turn off any you don’t need.',
    );
    expect(
      screen.getByLabelText(
        'Sample reminder from JustGO at 8:00 AM: Today’s challenge is ready. You’ve got this.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/heads-up before your free week/)).toBeNull();
    expect(
      screen.getByRole('switch', { name: 'Morning reminder' }),
    ).toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'Midday reminder' }),
    ).not.toBeChecked();
    expect(
      screen.getByRole('switch', { name: 'Evening reminder' }),
    ).toBeChecked();

    await fireEvent.press(
      screen.getByRole('switch', { name: 'Midday reminder' }),
    );
    expect(
      screen.getByRole('switch', { name: 'Midday reminder' }),
    ).toBeChecked();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Morning time, 8:00 AM' }),
    );
    expect(screen.getByRole('radio', { name: 'Hour 8' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Minute 00' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'AM' })).toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Hour 9' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Minute 15' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'PM' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.queryByRole('radio', { name: 'PM' })).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Morning time, 9:15 PM' }),
    ).toBeTruthy();
    // Nothing is saved until the user picks Remind me or Not now.
    expect(savedAnswers(storage).reminderTimes).toBeUndefined();

    await fireEvent.press(screen.getByRole('button', { name: 'Remind me' }));
    expect(
      await screen.findByRole('header', { name: commitmentHeader }),
    ).toBeTruthy();
    expect(savedAnswers(storage).reminderTimes).toEqual({
      remind: true,
      slots: {
        morning: { on: true, time: { hour: 21, minute: 15 } },
        midday: { on: true, time: { hour: 12, minute: 30 } },
        evening: { on: true, time: { hour: 19, minute: 0 } },
      },
    });
  });

  it('keeps the time on Cancel and turns 12 AM into midnight', async () => {
    await render(
      <OnboardingFlow
        storage={storageWith({ step: 'reminder-times', answers: {} })}
      />,
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Evening time, 7:00 PM' }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Hour 12' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    expect(
      screen.getByRole('button', { name: 'Evening time, 7:00 PM' }),
    ).toBeTruthy();

    await fireEvent.press(
      screen.getByRole('button', { name: 'Evening time, 7:00 PM' }),
    );
    await fireEvent.press(screen.getByRole('radio', { name: 'Hour 12' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'AM' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      screen.getByRole('button', { name: 'Evening time, 12:00 AM' }),
    ).toBeTruthy();
  });

  // Board JG-OB-navy-14t2b draws 57, 58 and 59 above 00: the hour and minute
  // wheels go round, and VoiceOver still lists each value once.
  it('wraps the hour and minute wheels past their ends', async () => {
    await render(
      <OnboardingFlow
        storage={storageWith({ step: 'reminder-times', answers: {} })}
      />,
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Morning time, 8:00 AM' }),
    );
    expect(screen.getAllByRole('radio', { name: /^Hour / })).toHaveLength(12);
    expect(screen.getAllByRole('radio', { name: /^Minute / })).toHaveLength(60);
    expect(screen.getAllByRole('radio', { name: /^(AM|PM)$/ })).toHaveLength(2);
    // The keyboard reaches each value once too. On web, Pressable sets its own
    // tabIndex and ignores `focusable`, so the copies need tabIndex -1.
    const minuteRows = within(screen.getByLabelText('Minute')).getAllByRole(
      'radio',
      { includeHiddenElements: true },
    );
    expect(minuteRows).toHaveLength(180);
    expect(minuteRows.filter((row) => row.props.tabIndex !== -1)).toHaveLength(
      60,
    );

    // The rows a sighted user sees around the band, and a drag one row up.
    const around = (wheel: string, picked: string) => {
      const rows = within(screen.getByLabelText(wheel)).getAllByRole('radio', {
        includeHiddenElements: true,
      });
      const band = rows.indexOf(screen.getByRole('radio', { name: picked }));
      return {
        shown: rows
          .slice(band - 3, band + 4)
          .map(
            (row) =>
              within(row).getByText(/./, { includeHiddenElements: true }).props
                .children as string,
          ),
        up: async () => {
          const list = screen.getByLabelText(wheel);
          await fireEvent(list, 'scrollBeginDrag');
          await fireEvent.scroll(list, {
            nativeEvent: { contentOffset: { y: (band - 1) * 26 } },
          });
          await fireEvent(list, 'scrollEndDrag');
        },
      };
    };
    const minutes = around('Minute', 'Minute 00');
    expect(minutes.shown).toEqual(['57', '58', '59', '00', '01', '02', '03']);
    await minutes.up();
    expect(screen.getByRole('radio', { name: 'Minute 59' })).toBeChecked();

    await fireEvent.press(screen.getByRole('radio', { name: 'Hour 1' }));
    const hours = around('Hour', 'Hour 1');
    expect(hours.shown).toEqual(['10', '11', '12', '1', '2', '3', '4']);
    await hours.up();
    expect(screen.getByRole('radio', { name: 'Hour 12' })).toBeChecked();
    // The wheels settle back on their middle copy without changing the pick.
    await act(() => new Promise((settled) => setTimeout(settled, 200)));
    expect(screen.getByRole('radio', { name: 'Hour 12' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      screen.getByRole('button', { name: 'Morning time, 12:59 AM' }),
    ).toBeTruthy();
  });

  // Tab, Full Keyboard Access and VoiceOver scroll a wheel to show the row
  // they focus. That scroll has no drag, and the picked time stays.
  it('keeps the picked time when focus scrolls a wheel', async () => {
    await render(
      <OnboardingFlow
        storage={storageWith({ step: 'reminder-times', answers: {} })}
      />,
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Morning time, 8:00 AM' }),
    );
    const hours = screen.getByLabelText('Hour');
    const rows = within(hours).getAllByRole('radio', {
      includeHiddenElements: true,
    });
    const hourOne = rows.indexOf(screen.getByRole('radio', { name: 'Hour 1' }));
    await fireEvent.scroll(hours, {
      nativeEvent: { contentOffset: { y: hourOne * 26 } },
    });
    expect(screen.getByRole('radio', { name: 'Hour 8' })).toBeChecked();
    await act(() => new Promise((settled) => setTimeout(settled, 200)));
    expect(screen.getByRole('radio', { name: 'Hour 8' })).toBeChecked();

    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(
      screen.getByRole('button', { name: 'Morning time, 8:00 AM' }),
    ).toBeTruthy();
  });

  // Board JG-OB-navy-14t2b's peach glow, `radial-gradient(70% 45% at 50% 0%)`
  // over the fill, and its 14pt close X at stroke 2 in an 18pt box.
  it('draws the board glow and close X on the time sheet', async () => {
    await render(
      <OnboardingFlow
        storage={storageWith({ step: 'reminder-times', answers: {} })}
      />,
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Morning time, 8:00 AM' }),
    );
    const glow = screen.getByTestId('time-sheet-glow', {
      includeHiddenElements: true,
    });
    expect(StyleSheet.flatten(glow.props.style)).toEqual({
      position: 'absolute',
      left: '-20%',
      width: '140%',
      top: '-45%',
      height: '90%',
    });
    // Peach at alpha 0x33 (0.2) in the middle, fading to clear at the edge.
    expect(
      glow.queryAll((node) => node.type === 'RNSVGRadialGradient')[0]!.props,
    ).toMatchObject({
      cx: '50%',
      cy: '50%',
      gradient: [0, 0x33fce1cb, 1, 0x00fce1cb],
    });

    const close = screen.getByRole('button', { name: 'Close' });
    const x = close.queryAll((node) => node.type === 'RNSVGSvgView')[0]!;
    expect(x.props).toMatchObject({ width: 18, height: 18 });
    expect(
      close.queryAll((node) => node.type === 'RNSVGGroup')[0]!.props,
    ).toMatchObject({ strokeWidth: 2 });
    expect(
      close.queryAll((node) => node.type === 'RNSVGPath')[0]!.props,
    ).toMatchObject({ d: 'M2 2l14 14M16 2 2 16' });
  });

  // The navy fill must cover the whole sheet. An Svg with no size draws
  // 300x150 on web, which left most of the sheet see-through.
  it('fills the whole time sheet with its navy material', async () => {
    await render(
      <OnboardingFlow
        storage={storageWith({ step: 'reminder-times', answers: {} })}
      />,
    );
    await fireEvent.press(
      await screen.findByRole('button', { name: 'Morning time, 8:00 AM' }),
    );
    let sheet = screen.getByRole('radio', { name: 'Hour 8' });
    while (StyleSheet.flatten(sheet.props.style)?.borderTopLeftRadius !== 32) {
      sheet = sheet.parent!;
    }
    const fill = sheet.queryAll((node) => node.type === 'RNSVGSvgView')[0]!;
    expect(fill.props).toMatchObject({ width: '100%', height: '100%' });
  });

  it('turns Remind me off with every time off, and Not now saves the choice', async () => {
    const storage = storageWith({ step: 'reminder-times', answers: {} });
    await render(<OnboardingFlow storage={storage} />);
    const remind = await screen.findByRole('button', { name: 'Remind me' });
    await fireEvent.press(
      screen.getByRole('switch', { name: 'Morning reminder' }),
    );
    await fireEvent.press(
      screen.getByRole('switch', { name: 'Evening reminder' }),
    );
    expect(remind).toBeDisabled();

    await fireEvent.press(screen.getByRole('button', { name: 'Not now' }));
    expect(
      await screen.findByRole('header', { name: commitmentHeader }),
    ).toBeTruthy();
    expect(savedAnswers(storage).reminderTimes).toMatchObject({
      remind: false,
      slots: { morning: { on: false }, evening: { on: false } },
    });
  });

  it('mentions the free-week heads-up only with billing on', async () => {
    process.env.EXPO_PUBLIC_BILLING_ENABLED = 'true';
    await render(
      <OnboardingFlow
        storage={storageWith({ step: 'reminder-times', answers: {} })}
      />,
    );
    expect(
      await screen.findByText('Plus a heads-up before your free week ends.'),
    ).toBeTruthy();
  });
});
