import type { MotionValue, MotionPath, MotionVec } from "@scenurgy/asset-sdk";

/** @param seed - Unsigned actor seed. @param path - Stable channel, not list position.
 * @returns One draw in [0,1). An integer avalanche keeps adjacent finger
 * names decorrelated without advancing mutable PRNG state during seek. */
export function draw(seed: number, path: string) {
  let h = seed ^ 2166136261;
  for (let i = 0; i < path.length; i++) h = Math.imul(h ^ path.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** @param t - Envelope progress. @returns Cubic Hermite with resting endpoints. */
export function ease(t: number) {
  return t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
}
export type Curve = (t: number) => number;
/** @param v - Checked request. @param random - Stable unit draw for this channel.
 * @param fallback - Domain-specific automatic value.
 * @returns Normalized-time channel. Outside keyed intervals hold the nearest key.
 * Binary search keeps long mocap tracks independent of playback direction. */
export function curve(v: MotionValue | undefined, random: number, fallback = 0): Curve {
  if (v === undefined || v === "auto") return () => fallback;
  if (typeof v === "number") return () => v;
  if ("range" in v) {
    const [a, b] = v.range;
    const value = a + (b - a) * random;
    return () => value;
  }
  const { keys, ease: mode } = v;
  // A hand can pass through a guide point without stopping there. The
  // weighted harmonic mean (PCHIP) follows the gentler neighbouring slope
  // when the spacing is uneven. Extrema, plateaux and the two held ends
  // have zero derivative, so weights and facial coefficients stay in range.
  // Compute derivatives once per score, in value per unit phase.
  const slopes =
    mode === "flow"
      ? keys.map(([time, value], i) => {
          const prev = keys[i - 1],
            next = keys[i + 1];
          if (!prev || !next) return 0;
          const left = time - prev[0],
            right = next[0] - time;
          const a = (value - prev[1]) / left,
            b = (next[1] - value) / right;
          if (!a || !b || Math.sign(a) !== Math.sign(b)) return 0;
          const w = (2 * right + left) / (3 * (left + right));
          const slope = 1 / (w / a + (1 - w) / b);
          // Two nearly coincident subnormal timestamps can overflow both
          // secants. Rest at that one unrepresentable tangent.
          return Number.isFinite(slope) ? slope : 0;
        })
      : undefined;
  return (t) => {
    let a = 0,
      b = keys.length;
    while (a < b) {
      const m = (a + b) >>> 1;
      if ((keys[m]?.[0] ?? 1) <= t) a = m + 1;
      else b = m;
    }
    const l = keys[a - 1],
      r = keys[a];
    if (!l) return r?.[1] ?? 0;
    if (!r || mode === "hold") return l[1];
    const u = (t - l[0]) / (r[0] - l[0]);
    if (slopes) {
      // Scale derivatives by this span to switch from phase to local u.
      // Factor the Hermite tangent terms to keep both endpoints exact.
      const dt = r[0] - l[0];
      const correction =
        u * (1 - u) * ((1 - u) * (dt * (slopes[a - 1] ?? 0)) - u * (dt * (slopes[a] ?? 0)));
      const y = l[1] + ease(u) * (r[1] - l[1]) + correction;
      return Math.max(Math.min(l[1], r[1]), Math.min(Math.max(l[1], r[1]), y));
    }
    const f =
      mode === "linear" ? u : mode === "smoother" ? u * u * u * (10 + u * (6 * u - 15)) : ease(u);
    return l[1] + f * (r[1] - l[1]);
  };
}
/** @param seed - Immutable score seed. @param id - Independent track or prop name.
 * @returns A channel compiler for one time base. */
export function author(seed: number, id: string) {
  const scalar = (name: string, v: MotionValue | undefined, fallback = 0) =>
    curve(v, draw(seed, id + "/" + name), fallback);
  const vector = (name: string, v: MotionPath) => {
    const x = scalar(name + "x", v[0]),
      y = scalar(name + "y", v[1]),
      z = scalar(name + "z", v[2]);
    return (t: number): MotionVec => [x(t), y(t), z(t)];
  };
  return { scalar, vector };
}
/** @param rate - Cycles per second at normalized progress.
 * @param period - Seconds per pass. @returns Accumulated cycles without
 * the frequency-times-time phase jumps of a variable-speed oscillator. */
export function integral(rate: Curve, period: number): Curve {
  const n = Math.min(4096, Math.max(32, Math.ceil(period * 60)));
  const table = new Float64Array(n + 1);
  let sum = 0;
  for (let i = 0; i < n; i++) table[i + 1] = sum += (rate((i + 0.5) / n) * period) / n;
  return (t) => {
    const f = t * n,
      i = Math.floor(f),
      v = table[i] ?? sum;
    return v + ((table[i + 1] ?? sum) - v) * (f - i);
  };
}
