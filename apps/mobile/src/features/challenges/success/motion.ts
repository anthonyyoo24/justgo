/**
 * The Success animation from the motion board, as pure functions of the time
 * since the screen appeared. Positions are in the board's 390-point phone
 * frame, relative to the badge center. The view samples each track into an
 * `Animated` interpolation, so the native driver can run it.
 */
export const successMotionEnd = 3200;

/** The board's frame size and the badge center inside the art area. */
export const frame = { width: 390, artHeight: 272, badgeY: 120 } as const;

const clamp = (value: number, min = 0, max = 1) =>
  Math.min(max, Math.max(min, value));
const segment = (t: number, start: number, duration: number) =>
  clamp((t - start) / duration);
const lerp = (from: number, to: number, p: number) => from + (to - from) * p;
const outCubic = (p: number) => 1 - Math.pow(1 - p, 3);
const outBack = (p: number, s = 1.9) => {
  const q = p - 1;
  return 1 + (s + 1) * q * q * q + s * q * q;
};

/** A value over one stretch of the timeline. It holds its end values outside. */
export type Track = {
  start: number;
  duration: number;
  at: (t: number) => number;
};
const track = (
  start: number,
  duration: number,
  at: (t: number) => number,
): Track => ({ start, duration, at });

const raysIn = (t: number) => outCubic(segment(t, 150, 480));
const badgeIn = (t: number) => segment(t, 200, 540);
const rise = (start: number) => (t: number) => outCubic(segment(t, start, 420));

export const timeline = {
  raysOpacity: track(150, 480, raysIn),
  raysScale: track(150, 480, (t) => lerp(0.55, 1, raysIn(t))),
  badgeOpacity: track(200, 110, (t) => segment(t, 200, 110)),
  badgeScale: track(200, 540, (t) =>
    badgeIn(t) <= 0 ? 0.001 : outBack(badgeIn(t)),
  ),
  badgeRotate: track(200, 540, (t) => (1 - outCubic(badgeIn(t))) * -18),
  check: track(560, 320, (t) => outCubic(segment(t, 560, 320))),
  title: track(320, 420, rise(320)),
  message: track(430, 420, rise(430)),
  action: track(1400, 420, rise(1400)),
} as const;

/** How far each piece rises into place, in frame points. */
export const riseDistance = { title: 14, message: 14, action: 22 } as const;

/** The rays turn 360 degrees over 19 pulses, so both loops meet seamlessly. */
const pulsePeriod = 2 * Math.PI * 420;
export const rayLoop = { duration: Math.round(pulsePeriod * 19), pulses: 19 };
export const rayPulse = (p: number) =>
  1 + 0.06 * Math.sin(2 * Math.PI * rayLoop.pulses * p);

// Badge geometry, centered on (0, 0).
const hexagon = (radius: number, dy = 0) =>
  Array.from({ length: 6 }, (_, i) => {
    const angle = ((60 * i - 90) * Math.PI) / 180;
    return `${(radius * Math.cos(angle)).toFixed(2)},${(dy + radius * Math.sin(angle)).toFixed(2)}`;
  });
const closedPath = (points: string[]) => `M${points.join('L')}Z`;
export const badge = {
  shadow: closedPath(hexagon(48, 4.8)),
  face: closedPath(hexagon(48)),
  rim: closedPath(hexagon(54.2)),
  check: 'M-18 1.2l12 12 25.2-27.6',
  /** The check runs left to right, so a wipe across it draws it. */
  checkBox: { left: -22.2, top: -18.6, width: 45.6, height: 36 },
  size: 140,
} as const;
export const rays = (() => {
  let path = '';
  for (let i = 0; i < 18; i++) {
    const a0 = ((i * 20 - 3.4) * Math.PI) / 180;
    const a1 = ((i * 20 + 3.4) * Math.PI) / 180;
    path += `M0,0L${(320 * Math.cos(a0)).toFixed(1)},${(320 * Math.sin(a0)).toFixed(1)}L${(320 * Math.cos(a1)).toFixed(1)},${(320 * Math.sin(a1)).toFixed(1)}Z`;
  }
  return { path, glowRadius: 118, fadeRadius: 200 };
})();

export type ConfettiKind = 'square' | 'dot' | 'star';
export type Confetti = {
  kind: ConfettiKind;
  color: number;
  size: number;
  /** Visible from `start` for `life` milliseconds. */
  start: number;
  life: number;
  x: (t: number) => number;
  y: (t: number) => number;
  opacity: (t: number) => number;
  rotate: (t: number) => number;
  scaleX: (t: number) => number;
  scaleY: (t: number) => number;
};

// The board's seeded generator, so every run throws the same confetti.
function random(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** One burst from the badge: drag slows each piece and gravity pulls it down. */
export const confetti: readonly Confetti[] = (() => {
  const r = random(7);
  const kinds: ConfettiKind[] = ['square', 'square', 'dot', 'star'];
  const gravity = 620;
  const drag = 2.1;
  return Array.from({ length: 84 }, () => {
    const angle = -Math.PI / 2 + (r() - 0.5) * Math.PI * 1.55;
    const speed = lerp(260, 640, r());
    const jitter = r() * 16;
    const jitterAngle = r() * Math.PI * 2;
    const x0 = Math.cos(jitterAngle) * jitter;
    const y0 = Math.sin(jitterAngle) * jitter;
    const start = 250 + r() * 70;
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed - 30;
    const life = lerp(1800, 2700, r());
    const kind = kinds[Math.floor(r() * kinds.length)] ?? 'square';
    const color = Math.floor(r() * 6);
    const spin0 = r() * Math.PI * 2;
    const spin = (r() - 0.5) * 14;
    const flip = 5 + r() * 9;
    const size = lerp(0.75, 1.25, r());
    const seconds = (t: number) => clamp(t - start, 0, life) / 1000;
    const travel = (t: number) => 1 - Math.exp(-drag * seconds(t));
    const pop = (t: number) => outCubic(segment(t - start, 0, 90));
    return {
      kind,
      color,
      size,
      start,
      life,
      x: (t) => x0 + (vx * travel(t)) / drag,
      y: (t) =>
        y0 +
        (gravity / drag) * seconds(t) +
        ((vy - gravity / drag) * travel(t)) / drag,
      opacity: (t) =>
        t < start || t > start + life
          ? 0
          : 1 - segment(t - start, life - 650, 650),
      rotate: (t) => ((spin0 + spin * seconds(t)) * 180) / Math.PI,
      scaleX: pop,
      scaleY: (t) =>
        kind === 'square' ? pop(t) * Math.cos(flip * seconds(t)) : pop(t),
    };
  });
})();

/** A five-point star of radius 1, centered on (0, 0). */
export const starPath = `M${Array.from({ length: 10 }, (_, i) => {
  const radius = i % 2 ? 0.45 : 1;
  const angle = -Math.PI / 2 + (i * Math.PI) / 5;
  return `${(Math.cos(angle) * radius).toFixed(3)},${(Math.sin(angle) * radius).toFixed(3)}`;
}).join('L')}Z`;

/**
 * The streak screen from the motion board: a flame grows with one overshoot
 * and then sways, while the title and Continue rise in. Positions are in the
 * same 390-point frame as Success.
 */
const outQuad = (p: number) => 1 - (1 - p) * (1 - p);
const smooth = (p: number) => p * p * (3 - 2 * p);
const flameStart = 0.2;
const flameGrowth: readonly (readonly [
  number,
  number,
  (p: number) => number,
])[] = [
  [300, 0.29, (p) => p],
  [330, 0.36, (p) => p],
  [600, 0.97, (p) => p],
  [700, 1.11, outQuad],
  [950, 1, smooth],
];
const keyed = (t: number) => {
  let [t0, v0] = [0, flameStart];
  if (t <= t0) return v0;
  for (const [t1, v1, ease] of flameGrowth) {
    if (t <= t1) return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
    [t0, v0] = [t1, v1];
  }
  return v0;
};

/** The board holds Continue until today's ring fills at 3.2 s; with no week row it follows the flame. */
export const streakMotionEnd = 1400;

export const streakTimeline = {
  flameOpacity: track(0, 130, (t) => lerp(0.4, 1, segment(t, 0, 130))),
  flameScale: track(0, 950, keyed),
  title: track(150, 300, (t) => outCubic(segment(t, 150, 300))),
  action: track(1100, 300, (t) => outCubic(segment(t, 1100, 300))),
} as const;

export const streakRise = { title: 12, action: 14 } as const;

/** One idle sway of the settled flame, about its base. */
export const flameSway = {
  start: 950,
  duration: 1300,
  angle: 3,
  stretch: 0.03,
};

/** The board's flame at rest, in a 132 by 150 box: a round bulb, a tall tongue and a light core. */
export const flame = {
  outer:
    'M20,100 C18,80 24,62 30,48 C34,58 40,66 44,72 C44,50 58,26 74,6 C80,24 94,44 90,68 C96,62 100,58 104,54 C114,68 116,86 112,100 A46,46 0 0 1 20,100Z',
  core: 'M66,84 C69,94 75,99 77,107 C79,103 82,100 85,98 C88,106 89,112 89,118 A23,23 0 0 1 43,118 C43,110 45,104 48,100 C51,103 53,106 55,108 C57,98 62,92 66,84Z',
  viewBox: '0 0 132 150',
  width: 108,
  height: 123,
  /** The flame box's top in the frame, below the status bar. */
  top: 211,
} as const;
