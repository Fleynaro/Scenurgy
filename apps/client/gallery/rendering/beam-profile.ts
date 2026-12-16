/** Shared art profile in luminous-radius units. Fixed costs at any LOD. */
export const beamCurve = {
  inner: 0.24,
  shoulder: 0.78,
  extentBase: 2.35,
  extentGrow: 1.95,
  gauss: 1.52,
  gaussGrow: 1.45,
  weak: 0.51,
  gain: 0.39,
  minWhite: 0.75,
} as const;

/** @param a - Transition start. @param b - Transition end. @param x - Sample. */
function smooth(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** @param d - Transverse distance in radius units. @param halo - Halo intensity.
 * @param white - White-core control. @returns Channels for the thumbnail renderer. */
export function beamAt(d: number, halo: number, white: number) {
  const p = beamCurve;
  const peak = 1 - smooth(p.inner, p.shoulder, d);
  const width = p.extentBase + p.extentGrow * halo;
  const shoulder =
    Math.exp((-d * d * p.gauss) / (1 + p.gaussGrow * halo)) *
    (1 - smooth(width * 0.64, width, d)) *
    (p.weak + halo * p.gain);
  return { alpha: Math.max(peak, shoulder), white: peak * (p.minWhite + (1 - p.minWhite) * white) };
}
