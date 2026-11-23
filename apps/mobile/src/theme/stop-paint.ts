/** A gradient stop's paint: an opaque color and the alpha it is drawn at. */
export type StopPaint = { stopColor: string; stopOpacity: number };

const rgbForm =
  /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(\d*\.?\d+)\s*)?\)$/i;
const hexForm = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

const hex = (channels: readonly number[]) =>
  `#${channels
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

function split(color: string): { rgb: string; alpha: number } {
  if (color === 'transparent') return { rgb: '#000000', alpha: 0 };
  const rgb = rgbForm.exec(color);
  if (rgb)
    return {
      rgb: hex([Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]),
      alpha: rgb[4] === undefined ? 1 : Number(rgb[4]),
    };
  const digits = hexForm.exec(color)?.[1];
  if (!digits) return { rgb: color, alpha: 1 };
  const full =
    digits.length <= 4
      ? [...digits].map((digit) => digit + digit).join('')
      : digits;
  const channels = full.match(/../g)!.map((pair) => parseInt(pair, 16));
  return {
    rgb: hex(channels.slice(0, 3)),
    alpha: channels.length === 4 ? channels[3]! / 255 : 1,
  };
}

/**
 * Spread onto an SVG `<Stop>`. react-native-svg on iOS replaces a stop
 * color's alpha with `stopOpacity`, so a theme role written as `rgba()` or
 * 8-digit hex would paint opaque there. This moves the alpha into
 * `stopOpacity`, times any explicit `opacity`. Named colors other than
 * `transparent` pass through.
 */
export function stopPaint(color: string, opacity = 1): StopPaint {
  const { rgb, alpha } = split(color);
  return { stopColor: rgb, stopOpacity: alpha * opacity };
}
