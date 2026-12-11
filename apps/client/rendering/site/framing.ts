import type { SiteGeometry, SitePoint } from "@scenurgy/settlement-pack";

/** Fit the perspective frustum to the actual skyline. Using the highest tower at every
 * corner of a broad survey would reserve empty sky. The two inequalities per screen axis are
 * linear in the camera-plane shift and distance; their extrema identify a tight, centred fit.
 * @param g - Actual uploaded geometry. @param a - Azimuth. @param b - Polar angle.
 * @param fov - Vertical angle in radians. @param aspect - Render buffer aspect ratio.
 * @returns Target and distance for the canonical overview. */
export function surveyFraming(
  g: SiteGeometry,
  a: number,
  b: number,
  fov: number,
  aspect: number,
): { center: SitePoint; radius: number } {
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  const h = Math.tan(fov / 2) * 0.91,
    v = h * aspect;
  let uMin = Infinity,
    uMax = -Infinity,
    rMin = Infinity,
    rMax = -Infinity;
  for (const { positions: p } of g.batches)
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i] ?? 0,
        y = p[i + 1] ?? 0,
        z = p[i + 2] ?? 0,
        flat = x * ca + z * sa,
        toward = flat * sb + y * cb,
        up = y * sb - flat * cb,
        right = x * sa - z * ca;
      uMin = Math.min(uMin, up - toward * h);
      uMax = Math.max(uMax, up + toward * h);
      rMin = Math.min(rMin, right - toward * v);
      rMax = Math.max(rMax, right + toward * v);
    }
  const u = (uMin + uMax) / 2,
    r = (rMin + rMax) / 2;
  return {
    center: [r * sa - u * ca * cb, u * sb, -r * ca - u * sa * cb],
    radius: Math.max((uMax - uMin) / (2 * h), (rMax - rMin) / (2 * v)),
  };
}
