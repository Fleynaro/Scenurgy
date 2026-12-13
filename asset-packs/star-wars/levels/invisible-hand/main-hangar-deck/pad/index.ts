import type { ApronStock, Rect, Site } from "../stock";
import type { Paint, Role } from "../identity";

/** Positive angle advances +X toward +Z. All internal angles are radians. */
const turn = Math.PI * 2;
const wrap = (t: number) => t - turn * Math.floor(t / turn);
/** A pad is an inlaid rectangular stock tile, not a raised disc. All
 * rings, keys and the rectangular surround share radial edges. Angle
 * breakpoints include the EXACT cell corners; clipping a coarse circle onto
 * a rectangle without these points would shave holes out of the apron. */
export function appendRoundel(k: ApronStock, id: string, box: Rect, radius: number) {
  const { x0, x1, z0, z1 } = box,
    x = (x0 + x1) / 2,
    z = (z0 + z1) / 2,
    a = (x1 - x0) / 2,
    b = (z1 - z0) / 2,
    c = k.c;
  if (!(radius > 0 && radius < Math.min(a, b))) throw RangeError("Roundel outside the plate");
  // Circle samples are multiples of four so all axial extrema survive
  // decimation. Corner and index events are added, not snapped to this grid.
  const intervals = k.lod === 0 ? 64 : k.lod === 1 ? 36 : 20;
  const angles = Array.from({ length: intervals }, (_, i) => (turn * i) / intervals);
  for (const sx of [-a, a]) for (const sz of [-b, b]) angles.push(wrap(Math.atan2(sz, sx)));
  const pitch = turn / c.keyCount,
    phase = (c.rotation * Math.PI) / 180;
  for (let i = 0; i < c.keyCount; i++)
    for (const side of [-1, 1]) {
      angles.push(wrap(phase + pitch * (i + (side * c.keyWidth) / 2)));
    }
  // Merge coincident cardinal rays such as a phase of zero and the fan
  // axis. This removes only sub-float noise, never an admitted marking.
  angles.sort((a, b) => a - b);
  const events = angles.filter(
    (t, i) => t < turn - 1e-6 && (!i || t - (angles[i - 1] ?? 0) > 1e-6),
  );
  const outer = 1 - c.bandWidth,
    gear = outer - c.gapWidth,
    disc = c.hubRatio;
  const pin = k.lod === 2 ? 0 : c.pinWidth;
  // The inner and outer hairlines are wider than a trim stroke (1.5×
  // and 1.4×). Index reach is a fraction of the remaining width; this
  // keeps the keyed annulus strictly outside the inner collar even when
  // the host selects a wide band, tiny gap and oversized hub together.
  const shoulder = gear - pin * 1.4,
    root = shoulder - c.keyReach * (shoulder - disc - pin * 1.5);
  // Limit rotation to .17 radians and to 18% of a single tooth pitch
  // before applying the signed sweep. Tight teeth must not twist through
  // each other when the coarse fan uses its fewest base samples.
  const skew = c.keySweep * Math.min(0.17, pitch * 0.18);
  for (const [i, t] of events.entries()) {
    const end = events[i + 1] ?? turn;
    // A centre ray intersects the nearer of the two rectangle sides.
    // A cardinal ray makes one denominator zero, deliberately yielding
    // Infinity so min chooses the other, finite intersection.
    const boundary = (angle: number): Site => {
      const u = Math.cos(angle),
        v = Math.sin(angle),
        r = Math.min(a / Math.abs(u), b / Math.abs(v));
      return [x + r * u, z + r * v];
    };
    const polar = (angle: number, r: number, delta = 0): Site => [
      x + radius * r * Math.cos(angle + delta),
      z + radius * r * Math.sin(angle + delta),
    ];
    let p = boundary(t),
      q = boundary(end);
    // Consecutive rings inherit their endpoint pair from the previous
    // ring. The inner witness rotates once, creating oblique index keys
    // rather than rotating each tooth as a disconnected decal.
    const band = (suffix: string, role: Role, paint: Paint, r: number, delta = 0) => {
      const m = polar(t, r, delta),
        n = polar(end, r, delta);
      k.plane(id + "." + suffix, role, paint, p, q, n, m);
      p = m;
      q = n;
    };
    band("apron", "apron", "slate", 1);
    // The two external keylines are finer than the central collar;
    // each occupies about 60% of a nominal stroke, only visible nearby.
    if (!k.lod) band("edge", "trim", "grout", 1 - pin * 0.57);
    band("hazard", "border", "amber", outer);
    if (!k.lod) band("return", "trim", "grout", outer - pin * 0.61);
    band("slip", "track", "slate", gear);
    if (pin) band("hairline", "line", "ink", shoulder);
    // Both tooth limits are already fan events. Its midpoint uniquely
    // selects the sector; double modulo preserves IDs across zero yaw.
    const u = ((t + end) * 0.5 - phase) / pitch,
      tooth = Math.round(u);
    const notch = Math.abs(u - tooth) < c.keyWidth / 2;
    const index = ((tooth % c.keyCount) + c.keyCount) % c.keyCount;
    band(
      notch ? "key." + String(index) : "meander",
      notch ? "align" : "meander",
      notch ? "ring" : "sand",
      root,
      skew,
    );
    band("meander", "meander", "sand", disc + pin * 1.5, skew);
    if (pin) band("collar", "line", "grout", disc, skew);
    k.plane(id + ".hub", "hub", "light", p, q, [x, z]);
  }
}
