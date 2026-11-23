import { stopPaint } from './stop-paint';

it.each([
  ['rgba(252, 225, 203, 0.30)', 1, '#FCE1CB', 0.3],
  ['rgba(241,164,113,.74)', 1, '#F1A471', 0.74],
  ['rgb(20, 47, 70)', 1, '#142F46', 1],
  ['#FCE1CB', 1, '#FCE1CB', 1],
  ['#fce1cb', 1, '#FCE1CB', 1],
  ['#FC9', 1, '#FFCC99', 1],
  ['#FCE1CB80', 1, '#FCE1CB', 128 / 255],
  ['#FC98', 1, '#FFCC99', 136 / 255],
  ['transparent', 1, '#000000', 0],
  ['white', 1, 'white', 1],
  ['rgba(255, 252, 248, 0.95)', 0.58, '#FFFCF8', 0.551],
  ['#FCE1CB', 0, '#FCE1CB', 0],
  ['white', 0.5, 'white', 0.5],
] as const)(
  'paints %s at opacity %s as an opaque %s at stop opacity %s',
  (color, opacity, stopColor, stopOpacity) => {
    const paint = stopPaint(color, opacity);
    expect(paint.stopColor).toBe(stopColor);
    expect(paint.stopOpacity).toBeCloseTo(stopOpacity, 6);
  },
);

it('keeps the explicit opacity at 1 when none is given', () => {
  expect(stopPaint('rgba(252, 225, 203, 0.16)')).toEqual({
    stopColor: '#FCE1CB',
    stopOpacity: 0.16,
  });
});
