import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { loaderDuration, loaderInset } from '../components/LoaderScreen';
import { OnboardingFlow } from '../OnboardingFlow';
import { onboardingStorageKey } from '../OnboardingProvider';

let mockReduceMotion = true;

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('../../../platform/motion/motion', () => ({
  useReduceMotion: () => mockReduceMotion,
}));
jest.mock('expo-status-bar', () => ({ StatusBar: () => null }));

function memoryStorage(saved: object) {
  const data = new Map([[onboardingStorageKey, JSON.stringify(saved)]]);
  return {
    getItem: (key: string) => Promise.resolve(data.get(key) ?? null),
    setItem: (key: string, value: string) => {
      data.set(key, value);
      return Promise.resolve();
    },
  };
}

afterEach(() => {
  mockReduceMotion = true;
});

type RenderedNode = {
  readonly props: { readonly style?: unknown };
  readonly parent: RenderedNode | null;
};

/** The opacity of the nearest ancestor that sets one: the `FadeUp`. */
function fadeOpacity(node: RenderedNode | null): unknown {
  for (let current = node; current; current = current.parent) {
    const style = StyleSheet.flatten(
      current.props.style as StyleProp<ViewStyle>,
    );
    if (style?.opacity !== undefined) return style.opacity;
  }
  return undefined;
}

type RenderedChild = RenderedNode & {
  readonly children: readonly (RenderedChild | string)[];
};

/** The style of the element just before `node` or its nearest wrapper. */
function previousSiblingStyle(
  node: RenderedChild,
): ViewStyle | null | undefined {
  for (let current = node; current.parent;) {
    const parent = current.parent as RenderedChild;
    const index = parent.children.indexOf(current);
    const before = parent.children[index - 1];
    if (before !== undefined && typeof before !== 'string') {
      return StyleSheet.flatten(before.props.style as StyleProp<ViewStyle>);
    }
    current = parent;
  }
  return undefined;
}

/** The flattened styles of `node` and its ancestors, nearest first. */
function ancestorStyles(node: RenderedNode | null): ViewStyle[] {
  const styles: ViewStyle[] = [];
  for (let current = node; current; current = current.parent) {
    const style = StyleSheet.flatten(
      current.props.style as StyleProp<ViewStyle>,
    );
    if (style) styles.push(style);
  }
  return styles;
}

describe('fact steps', () => {
  it('JG 14 shows both figures and the cited sources, then moves on', async () => {
    await render(
      <OnboardingFlow
        storage={memoryStorage({ step: 'fact-in-person', answers: {} })}
      />,
    );
    expect(
      await screen.findByRole('header', { name: 'Did you know…' }),
    ).toBeTruthy();
    expect(
      screen.getByText('Most people still want to meet in person'),
    ).toBeTruthy();
    expect(
      screen.getByText('60% of women would rather meet a partner in person.'),
    ).toBeTruthy();
    expect(
      screen.getByText(
        'Only 1 in 5 people under 30 who have a partner met them on a dating site or app.',
      ),
    ).toBeTruthy();
    expect(
      screen.getByText('Economist/YouGov (2018); Pew Research Center (2023)'),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Back' })).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByText('Now let’s personalize your growth plan.'),
    ).toBeTruthy();
  });

  it('JG 14 pins its source to the board’s bottom: 116, just above Continue', async () => {
    await render(
      <OnboardingFlow
        storage={memoryStorage({ step: 'fact-in-person', answers: {} })}
      />,
    );
    const source = await screen.findByText(
      'Economist/YouGov (2018); Pew Research Center (2023)',
    );
    // 128pt of the scaffold's bottom padding less 12 puts it at bottom: 116.
    expect(StyleSheet.flatten(source.props.style)).toMatchObject({
      marginBottom: -12,
    });
    // A growing gap just before it, held at 28pt or more, pushes it down.
    expect(previousSiblingStyle(source)).toEqual({
      flexGrow: 1,
      minHeight: 28,
    });
    // The body, and the scroll content around it, fill the screen's height.
    expect(ancestorStyles(source).some((s) => s.flexGrow === 1)).toBe(true);
  });

  it('JG 19 shows its three points and Craske et al., then moves on', async () => {
    await render(
      <OnboardingFlow
        storage={memoryStorage({ step: 'fact-nervous', answers: {} })}
      />,
    );
    expect(
      await screen.findByText('Feeling nervous matters less than you think'),
    ).toBeTruthy();
    expect(screen.getByText(/that didn’t predict worse results/)).toBeTruthy();
    expect(
      screen.getByText(/fear levels predicted better long-term results\.$/),
    ).toBeTruthy();
    expect(
      screen.getByText(/what you feared didn’t happen, or wasn’t as bad/),
    ).toBeTruthy();
    expect(screen.getByText('Craske et al. (2014)')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByRole('header', {
        name: 'How many women have you approached in your lifetime?',
      }),
    ).toBeTruthy();
  });

  it('JG 34 shows its three points with no source line, as drawn', async () => {
    await render(
      <OnboardingFlow
        storage={memoryStorage({ step: 'fact-freezing', answers: {} })}
      />,
    );
    expect(
      await screen.findByText(
        'When you bail on the approach, that doesn’t necessarily mean you lack courage',
      ),
    ).toBeTruthy();
    expect(screen.getByText(/built the habit yet/)).toBeTruthy();
    expect(screen.getByText(/the more reasons it’ll find/)).toBeTruthy();
    expect(screen.getByText(/^The 3-second rule: go before/)).toBeTruthy();
    expect(screen.queryByText(/\(\d{4}\)/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Continue' }));
    expect(
      await screen.findByRole('header', {
        name: 'Everything can change in 60 days',
      }),
    ).toBeTruthy();
  });
});

describe('loader steps', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  async function waitOut(ms: number) {
    await act(async () => {
      jest.advanceTimersByTime(ms);
      await Promise.resolve();
    });
  }

  it('JG 15 and JG 16 move on by themselves, and Back skips them', async () => {
    const { unmount } = await render(
      <OnboardingFlow
        storage={memoryStorage({
          step: 'personalize',
          answers: { name: 'Anthony' },
        })}
      />,
    );
    expect(
      await screen.findByRole('header', {
        name: 'Now let’s personalize your growth plan.',
      }),
    ).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    // The board's box: centred between top and bottom 96, 40pt at the sides
    // (the scaffold's 36 plus 4), so the peach phrase wraps whole to line 2.
    expect(loaderInset).toEqual({ side: 40, top: 96, bottom: 96 });
    expect(
      ancestorStyles(
        screen.getByText('Now let’s personalize your growth plan.'),
      ),
    ).toContainEqual({
      flexGrow: 1,
      justifyContent: 'center',
      marginHorizontal: 4,
      marginBottom: 48,
    });

    await waitOut(loaderDuration - 1);
    expect(
      screen.getByText('Now let’s personalize your growth plan.'),
    ).toBeTruthy();
    await waitOut(1);
    const quick = await screen.findByRole('header', {
      name: 'A few quick questions, Anthony.',
    });
    // The board balances the lines, so the name never sits alone on line 2.
    expect(quick.props.lineBreakStrategyIOS).toBe('push-out');

    await waitOut(loaderDuration);
    expect(
      await screen.findByRole('header', { name: 'How do you recharge?' }),
    ).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(
      await screen.findByText('Most people still want to meet in person'),
    ).toBeTruthy();
    unmount();
  });

  it('JG 16 leaves the name out when none was given', async () => {
    const { unmount } = await render(
      <OnboardingFlow
        storage={memoryStorage({ step: 'quick', answers: { name: '  ' } })}
      />,
    );
    expect(
      await screen.findByRole('header', { name: 'A few quick questions.' }),
    ).toBeTruthy();
    unmount();
  });

  it('a loader left with Back before its wait ends does not move on', async () => {
    const { unmount } = await render(
      <OnboardingFlow
        storage={memoryStorage({ step: 'personalize', answers: {} })}
      />,
    );
    await screen.findByText('Now let’s personalize your growth plan.');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(
      await screen.findByText('Most people still want to meet in person'),
    ).toBeTruthy();

    await waitOut(loaderDuration * 2);
    expect(
      screen.getByText('Most people still want to meet in person'),
    ).toBeTruthy();
    unmount();
  });

  it.each([
    { reduceMotion: true, startOpacity: 1 },
    { reduceMotion: false, startOpacity: 0 },
  ])(
    'with Reduce Motion $reduceMotion, the text starts at opacity $startOpacity, and the step still moves on after the same wait',
    async ({ reduceMotion, startOpacity }) => {
      mockReduceMotion = reduceMotion;
      const { unmount } = await render(
        <OnboardingFlow
          storage={memoryStorage({ step: 'quick', answers: { name: 'Sam' } })}
        />,
      );
      const text = await screen.findByText('A few quick questions, Sam.');
      expect(fadeOpacity(text)).toBe(startOpacity);

      await waitOut(loaderDuration);
      expect(
        await screen.findByRole('header', { name: 'How do you recharge?' }),
      ).toBeTruthy();
      unmount();
    },
  );
});
