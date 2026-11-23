/**
 * A theme role at a lower opacity, for the day sheet's rings and focus glow.
 * Roles written as `#RRGGBB` take the alpha. Any other form passes through.
 */
export function tint(color: string, alpha: number) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color)?.[1];
  if (!hex) return color;
  const value = parseInt(hex, 16);
  return `rgba(${value >> 16}, ${(value >> 8) & 255}, ${value & 255}, ${alpha})`;
}
