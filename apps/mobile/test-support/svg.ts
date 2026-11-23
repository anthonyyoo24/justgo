import { createElement } from 'react';

// Preserve authored SVG geometry and colors in component tests. Native SVG
// conversion is outside these tests; host elements remain inspectable with
// Test Renderer's public queryAll API.
export const Circle = 'Circle';
export const Defs = 'Defs';
export const Ellipse = 'Ellipse';
export const FeDropShadow = 'FeDropShadow';
export const Filter = 'Filter';
export const G = 'G';
export const LinearGradient = 'LinearGradient';
export const Path = 'Path';
export const RadialGradient = 'RadialGradient';
export const Rect = 'Rect';
export default 'Svg';

/**
 * react-native-svg on iOS replaces a stop color's alpha with `stopOpacity`
 * (1 when unset), while the web keeps it. A stop therefore paints the same on
 * both only as an opaque `#RRGGBB` color with its alpha in `stopOpacity`,
 * which `stopPaint()` produces.
 */
export function Stop(props: { stopColor?: unknown; stopOpacity?: unknown }) {
  const { stopColor, stopOpacity } = props;
  if (
    typeof stopColor !== 'string' ||
    !/^#[0-9A-F]{6}$/i.test(stopColor) ||
    typeof stopOpacity !== 'number'
  )
    throw new Error(
      `A gradient stop painted ${String(stopColor)} at stop opacity ${String(stopOpacity)}. iOS drops a stop color's alpha, so spread stopPaint(color) instead.`,
    );
  return createElement('Stop', props);
}
