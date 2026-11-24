import { timeline } from './motion';

// The Success motion boards (navy and cream) loop over 5.6 s. Continue holds
// until 14.64% (820 ms), then rises 22 points into place by 22.14% (1240 ms),
// as the board says: "then Continue at 0.82 s".
it('raises Continue from 820 ms to 1240 ms, as both Success motion boards do', () => {
  const { action } = timeline;
  expect(action.start).toBe(820);
  expect(action.start + action.duration).toBe(1240);
  expect(action.at(819)).toBe(0);
  expect(action.at(1030)).toBeGreaterThan(0.5);
  expect(action.at(1240)).toBe(1);
});
