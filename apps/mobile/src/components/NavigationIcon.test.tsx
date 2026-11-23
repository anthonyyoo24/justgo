jest.mock('react-native-svg', () =>
  jest.requireActual('../../test-support/svg'),
);
import { render } from '@testing-library/react-native';
import { NavigationIcon } from './NavigationIcon';

const parts = (screen: Awaited<ReturnType<typeof render>>) =>
  screen.container
    .queryAll((node) => node.type === 'Path' || node.type === 'Rect')
    .map(({ props }) => [props.fill, props.stroke, props.strokeWidth]);

// Boards A5 and A6 draw the selected Challenges card filled with its check cut
// out in the bar color; P1 draws the unselected card as an outline.
it('fills the selected Challenges card and cuts its check out in the bar color', async () => {
  const screen = await render(
    <NavigationIcon name="home" color="#F9EFE8" cutout="#0B2133" active />,
  );
  expect(screen.root).toHaveProp('width', 28);
  expect(screen.root).toHaveProp('height', 28);
  expect(parts(screen)).toEqual([
    ['none', '#F9EFE8', 1.9],
    ['#F9EFE8', 'none', 1.7],
    ['none', '#0B2133', 2],
  ]);
  await screen.rerender(
    <NavigationIcon name="home" color="#8A9AAA" cutout="#0B2133" />,
  );
  expect(parts(screen)).toEqual([
    ['none', '#8A9AAA', 1.7],
    ['none', '#8A9AAA', 1.7],
    ['none', '#8A9AAA', 1.7],
  ]);
});

it('outlines the Progress bars at 28 points in both states, as boards A5 and P1 do', async () => {
  const screen = await render(
    <NavigationIcon name="progress" color="#FCE1CB" cutout="#0B2133" active />,
  );
  expect(screen.root).toHaveProp('width', 28);
  expect(
    screen.container
      .queryAll((node) => node.type === 'Rect')
      .map(({ props }) => [props.x, props.y, props.height, props.fill]),
  ).toEqual([
    [4, 13, 7, 'none'],
    [10, 9, 11, 'none'],
    [16, 4, 16, 'none'],
  ]);
});
