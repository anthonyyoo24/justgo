/**
 * The Success animation from the motion board, as pure functions of the time
 * since the screen appeared. Positions are in the board's 390-point phone
 * frame, relative to the badge center. The view samples each track into an
 * `Animated` interpolation, so the native driver can run it.
 */
/**
 * The motion boards loop over 5.6 s and fade the screen out from 91.07%
 * (5.1 s) to replay, so the screen's own clock runs to 5.1 s, then holds.
 */
export const successMotionEnd = 5100;

/**
 * The board's frame width, and the badge center inside the art area. The art
 * starts just above the badge's rim and keeps the board's 152 points from the
 * badge center to the title.
 */
export const frame = { width: 390, artHeight: 212, badgeY: 60 } as const;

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
  action: track(820, 420, rise(820)),
} as const;

/** How far each piece rises into place, in frame points. */
export const riseDistance = { title: 14, message: 14, action: 22 } as const;

/**
 * The rays turn slowly and breathe until the boards start their replay fade,
 * then hold the pose they reach there.
 */
export const raysTurn = track(0, successMotionEnd, (t) => t * 0.007);
export const raysPulse = track(
  0,
  successMotionEnd,
  (t) => 1 + 0.06 * Math.sin(t / 420),
);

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
  outline: closedPath(hexagon(54.2)),
  /** A wide round-joined stroke gives the face and its shadow soft corners. */
  edgeWidth: 16.8,
  outlineWidth: 2.4,
  check: 'M-18 1.2l12 12 25.2-27.6',
  checkWidth: 8.4,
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
  return {
    path,
    glowRadius: 118,
    fadeRadius: 200,
    /**
     * Offset and share of the theme alpha for each stop, from the motion
     * boards' gMSr and gMSg. The rays keep half their alpha at 55%. The halo
     * disc keeps 46% at its edge, so it reads as a soft disc, not a fade.
     */
    fadeStops: [
      [0, 1],
      [0.55, 0.5],
      [1, 0],
    ],
    glowStops: [
      [0, 1],
      [0.93, 0.5],
      [1, 0.46],
    ],
  } as const;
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

/**
 * The motion boards loop over 6.4 s and fade the screen out from 92.19%
 * (5.9 s) to replay. The flame idles until then, so the screen's own clock
 * runs to 5.9 s, then holds.
 */
export const streakMotionEnd = 5900;
/** The boards let the idling flame shed embers until 4.4 s. */
const emberEnd = 4400;

export const streakTimeline = {
  flameOpacity: track(0, 130, (t) => lerp(0.4, 1, segment(t, 0, 130))),
  flameScale: track(0, 950, keyed),
  title: track(150, 300, (t) => outCubic(segment(t, 150, 300))),
  week: track(200, 250, (t) => outCubic(segment(t, 200, 250))),
  todayOpacity: track(3180, 250, (t) => clamp(segment(t, 3180, 250) * 2)),
  todayScale: track(3180, 250, (t) => {
    const q = segment(t, 3180, 250);
    return q <= 0 ? 0.55 : lerp(0.55, 1, outBack(q, 2.6));
  }),
  action: track(3420, 220, (t) => outCubic(segment(t, 3420, 220))),
} as const;

export const streakRise = { title: 12, week: 12, action: 14 } as const;

const f1 = (n: number) => n.toFixed(1);
/** The board's flame in a 132 by 150 box. `dx` and `ty` move the main tip, the rest the side licks. */
export const flamePath = (dx = 0, ty = 0, lx = 0, rx = 0, ly = 0, ry = 0) =>
  `M20,100 C18,80 24,62 ${f1(30 + lx)},${f1(48 + ly - Math.abs(lx) * 0.4)} C34,58 40,66 44,${f1(72 + ly * 0.3)} ` +
  `C${f1(44 + dx * 0.15)},50 ${f1(58 + dx * 0.35)},${f1(26 + ty * 0.6)} ${f1(74 + dx)},${f1(6 + ty)} ` +
  `C${f1(80 + dx * 0.6)},${f1(24 + ty * 0.5)} 94,44 90,${f1(68 + ry * 0.3)} ` +
  `C96,62 100,58 ${f1(104 + rx)},${f1(54 + ry - Math.abs(rx) * 0.5)} C114,68 116,86 112,100 A46,46 0 0 1 20,100Z`;
/** The flame's light core, whose tip and small tongues flicker on their own. */
export const corePath = (cx = 0, cy = 0, sl = 0, sr = 0) =>
  `M${f1(66 + cx)},${f1(84 + cy)} C69,94 75,99 77,107 C79,103 82,100 ${f1(85 + cx * 0.6)},${f1(98 + sr)} C88,106 89,112 89,118 ` +
  `A23,23 0 0 1 43,118 C43,110 45,104 ${f1(48 + cx * 0.6)},${f1(100 + sl)} C51,103 53,106 55,108 C57,98 62,92 ${f1(66 + cx)},${f1(84 + cy)}Z`;

/**
 * The flame's shape at `t`. It idles from 650 ms: the tip swings from a right
 * lean to a hook, the flame squats and springs back and each lick flickers.
 * The boards replay instead of ending, so here the idle eases back to the
 * rest pose over the last 400 ms, which is also the reduced-motion frame.
 */
export function flameShape(t: number) {
  const sway =
    segment(t, 650, 450) * (1 - smooth(segment(t, streakMotionEnd - 400, 400)));
  const w = (amp: number, period: number, phase = 0) =>
    amp * Math.sin((2 * Math.PI * t) / period + phase);
  const dx = sway * (w(22, 1300) + w(6, 530, 0.7));
  const ty = sway * (9 + w(10, 1700, 2) + w(4, 610));
  const lx = sway * (w(7, 820, 1) + w(3, 350));
  const rx = sway * (w(6, 700, 2) + w(2.5, 310, 1));
  const ly = sway * (w(9, 640, 0.3) + w(3, 290));
  const ry = sway * (w(9, 730, 2.5) + w(3, 330, 1.2));
  return {
    outer: flamePath(dx, ty, lx, rx, ly, ry),
    core: corePath(
      sway * (w(5, 600) + w(2, 270, 1) + dx * 0.12),
      sway * (w(5, 480, 1) + ty * 0.25),
      sway * w(4, 410, 0.5),
      sway * w(4, 450, 2),
    ),
  };
}

/** The flame in each week ring, its tip leaning a little right. */
export const flameIcon = { outer: flamePath(5), core: corePath() } as const;

export type SparkKind = 'streak' | 'pent' | 'tri' | 'dot';
/** One piece of the flame's burst, in frame points relative to the flame's upper middle. */
export type Spark = {
  kind: SparkKind;
  color: number;
  start: number;
  life: number;
  at: (t: number) => {
    x: number;
    y: number;
    opacity: number;
    pop: number;
    /** Radians: the travel direction of a streak, the spin of a shape. */
    angle: number;
    /** The share of its life still left, which shrinks a streak. */
    left: number;
  } | null;
  size: number;
};

function burst({
  seed,
  count,
  start,
  speed,
  life,
  gravity,
  drag,
  kinds,
  jitter,
  delay,
  fadeTail,
}: {
  seed: number;
  count: number;
  start: number;
  speed: readonly [number, number];
  life: readonly [number, number];
  gravity: number;
  drag: number;
  kinds: readonly SparkKind[];
  jitter: number;
  delay: number;
  fadeTail: number;
}): Spark[] {
  const r = random(seed);
  return Array.from({ length: count }, () => {
    const angle = -Math.PI / 2 + (r() - 0.5) * Math.PI * 2;
    const v = lerp(speed[0], speed[1], r());
    const j = r() * jitter;
    const ja = r() * Math.PI * 2;
    const x0 = Math.cos(ja) * j;
    const y0 = Math.sin(ja) * j;
    const t0 = start + r() * delay;
    const span = lerp(life[0], life[1], r());
    const kind = kinds[Math.floor(r() * kinds.length)] ?? 'dot';
    const color = Math.floor(r() * 6);
    const rot = r() * Math.PI * 2;
    const spin = (r() - 0.5) * 14;
    r(); // The board draws a flip for confetti squares, which a spark never uses.
    const size = lerp(0.75, 1.25, r());
    const vx = Math.cos(angle) * v;
    const vy = Math.sin(angle) * v;
    return {
      kind,
      color,
      start: t0,
      life: span,
      size,
      at: (t: number) => {
        const age = t - t0;
        if (age < 0 || age > span) return null;
        const s = age / 1000;
        const e = 1 - Math.exp(-drag * s);
        return {
          x: x0 + (vx * e) / drag,
          y: y0 + (gravity / drag) * s + ((vy - gravity / drag) * e) / drag,
          opacity: 1 - segment(age, span - fadeTail, fadeTail),
          pop: outCubic(segment(age, 0, 90)),
          angle: kind === 'streak' ? angle : rot + spin * s,
          left: 1 - age / span,
        };
      },
    };
  });
}

/** Where the burst leaves the flame, in the frame below the status bar. */
export const sparkOrigin = { x: 198, y: 240 } as const;

/** Long light streaks that shrink away fast, then slower small shapes, all with heavy drag. */
export const sparks: readonly Spark[] = [
  ...burst({
    seed: 3,
    count: 16,
    start: 1750,
    speed: [420, 560],
    life: [380, 480],
    gravity: 0,
    drag: 4.6,
    kinds: ['streak'],
    jitter: 10,
    delay: 40,
    fadeTail: 120,
  }),
  ...burst({
    seed: 5,
    count: 20,
    start: 1760,
    speed: [160, 330],
    life: [700, 950],
    gravity: 30,
    drag: 3.2,
    kinds: ['pent', 'tri', 'dot'],
    jitter: 14,
    delay: 60,
    fadeTail: 420,
  }),
];

/** A small ember drifting off the idling flame, in frame points below the status bar. */
export type Ember = {
  start: number;
  life: number;
  radius: number;
  at: (t: number) => { x: number; y: number; opacity: number } | null;
};

export const embers: readonly Ember[] = (() => {
  const r = random(19);
  const out: Ember[] = [];
  for (let t0 = 820; t0 < emberEnd; t0 += 190 + r() * 170) {
    const edge = r();
    const side = r() < 0.5 ? -1 : 1;
    const top = edge < 0.25;
    const life = 700 + r() * 450;
    const radius = 1.4 + r() * 1.1;
    const x0 = top ? 202 + (r() - 0.5) * 12 : 195 + side * (32 + r() * 10);
    const y0 = (top ? 268 + r() * 8 : 300 + r() * 42) - 50;
    const vx = top ? (r() - 0.5) * 24 : side * (16 + r() * 26);
    const vy = -(22 + r() * 34);
    out.push({
      start: t0,
      life,
      radius,
      at: (t) => {
        const age = t - t0;
        if (age < 0 || age > life) return null;
        const s = age / 1000;
        return {
          x: x0 + vx * s,
          y: y0 + vy * s,
          opacity:
            Math.min(1, age / 120) *
            (1 - segment(age, life * 0.45, life * 0.55)),
        };
      },
    });
  }
  return out;
})();

/** The board's flame at rest, in a 132 by 150 box: a round bulb, a tall tongue and a light core. */
export const flame = {
  outer: flamePath(),
  core: corePath(),
  viewBox: '0 0 132 150',
  width: 108,
  height: 123,
  /** The flame box's top in the frame, below the status bar. */
  top: 211,
} as const;
