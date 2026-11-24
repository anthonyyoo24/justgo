jest.mock('react-native-svg', () =>
  jest.requireActual('../../test-support/svg'),
);
import { render } from '@testing-library/react-native';
import { NavigationIcon } from './NavigationIcon';

const parts = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.container
    .queryAll((node) => node.type === 'Path' || node.type === 'Rect')
    .map(({ props }) => [props.fill, props.stroke, props.strokeWidth]);

// W1S1LF draws the Openers bubble as a 24 point outline at a 1.8 stroke.
it('outlines the Openers speech bubble at 24 points', async () => {
  const screen = await render(
    <NavigationIcon name="openers" color="#F9EFE8" />,
  );
  expect(screen.root).toHaveProp('width', 24);
  expect(screen.root).toHaveProp('height', 24);
  expect(
    screen.container.queryAll((node) => node.type === 'Path')[0]!.props.d,
  ).toBe('M7.9 20A9 9 0 1 0 4 16.1L2 22Z');
  expect(parts(screen)).toEqual([['none', '#F9EFE8', 1.8]]);
});

it('outlines the three Progress bars at 24 points', async () => {
  const screen = await render(
    <NavigationIcon name="progress" color="#4F6176" />,
  );
  expect(screen.root).toHaveProp('width', 24);
  expect(
    screen.container
      .queryAll((node) => node.type === 'Rect')
      .map(({ props }) => [props.x, props.y, props.height, props.fill]),
  ).toEqual([
    [4, 13, 7, 'none'],
    [10, 9, 11, 'none'],
    [16, 4, 16, 'none'],
  ]);
  expect(parts(screen)).toEqual(
    Array.from({ length: 3 }, () => ['none', '#4F6176', 1.8]),
  );
});
