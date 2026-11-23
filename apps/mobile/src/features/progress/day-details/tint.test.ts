import { tint } from './tint';

it('adds an alpha to a hex role and leaves other colors alone', () => {
  expect(tint('#F9EFE8', 0.38)).toBe('rgba(249, 239, 232, 0.38)');
  expect(tint('#102c49', 0.12)).toBe('rgba(16, 44, 73, 0.12)');
  expect(tint('rgba(249, 239, 232, 0.12)', 0.5)).toBe(
    'rgba(249, 239, 232, 0.12)',
  );
});
