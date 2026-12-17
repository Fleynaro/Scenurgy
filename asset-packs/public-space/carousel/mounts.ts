import type { Fixture } from "../workshop/fixture";
import type { V } from "../workshop/section";
import type { Plan } from "./index";

type Point = (forward: number, height: number, outside?: number) => V;
const moving = { solid: false };
const medium = { last: 1 as const };
const fine = { last: 0 as const };

/** @param f - Workshop. @param p - Padded coach configuration.
 * @param k - Unique carriage address. @param at - Station-local coordinates,
 * tangent first. @param yaw - The width axis faces out along the radius.
 * The paired scrolling rails have the same diagonal rise as their bench
 * backs. They ride the platform, without the horses' vertical motion. */
function carriage(f: Fixture, p: Plan, k: string, at: Point, yaw: number) {
  f.box(k + ".box", "carriage", "timber", at(-0.1, 0.206), [1.02, 0.434, 0.62], { yaw, ...moving });
  f.box(k + ".bench", "seat", "pad", at(-0.06, 0.45), [1.028, 0.125, 0.64], { yaw, ...moving });
  f.box(k + ".back", "back", "pad", at(-0.37, 0.799), [1.04, 0.7, 0.13], { yaw, ...moving });
  f.box(k + ".rail", "handrail", "trim", at(-0.37, 1.158), [1.174, 0.076, 0.148], { yaw, ...moving });
  f.box(k + ".apron", "board", "timber", at(0.42, 0.073), [1.08, 0.11, 0.57], { yaw, ...moving });
  for (const s of [-1, 1]) {
    const key = k + "." + s;
    const v = (t: number, h: number) => at(t, h, 0.53 * s);
    f.bar(key + ".nose", "post", "paint", v(0.32, 0.08), v(0.32, 0.75), 0.066, moving);
    f.bar(key + ".grip", "handrail", "trim", v(0.34, 0.72), v(-0.38, 0.96), 0.057, moving);
    f.bar(key + ".spine", "post", "paint", v(-0.38, 0.05), v(-0.38, 1.19), 0.055, moving);
    if (p.skirts) {
      f.box(key + ".wing", "carriage", "paint", v(-0.024, 0.352), [0.074, 0.66, 0.805],
        { yaw, ...moving });
      f.bar(key + ".roundel", "plaque", "trim", at(-0.03, 0.391, s * 0.552),
        at(-0.03, 0.391, 0.583 * s), 0.144, medium);
    }
  }
}

/** @param f - One carved animal, not a simulated rider or living actor.
 * @param p - Pose controls. @param k - Linked group. @param at - Tangent,
 * height above table and radial inset. @param yaw - Outward heading.
 * Short overlapping tapered sections form the flanks and hooked muzzle.
 * All four legs survive Far; only the harness and face dressing drop. */
function galloper(f: Fixture, p: Plan, k: string, at: Point, yaw: number) {
  f.bar(k + ".barrel", "carving", "timber", at(-0.37, 0.92), at(0.31, 0.955),
    0.228, { ...moving, taper: 0.9 });
  f.bar(k + ".croup", "carving", "timber", at(-0.35, 0.92), at(-0.52, 0.9),
    0.226, { ...moving, taper: 0.57 });
  f.bar(k + ".chest", "carving", "timber", at(0.301, 0.94), at(0.477, 1.013),
    0.196, { ...moving, taper: 0.61 });
  f.bar(k + ".neck", "carving", "timber", at(0.29, 0.975), at(0.497, 1.53),
    0.194, { ...moving, taper: 0.565 });
  f.bar(k + ".face", "carving", "timber", at(0.445, 1.462), at(0.756, 1.371),
    0.133, { ...moving, taper: 0.607 });
  f.bar(k + ".nose", "carving", "pad", at(0.723, 1.38), at(0.818, 1.33),
    0.084, { ...moving, taper: 0.87 });
  f.strand(k + ".tail", "hair", "pad", [at(-0.4, 1), at(-0.629, 0.958),
    at(-0.758, 0.716), at(-0.861, 0.638)], 0.062);
  f.strand(k + ".crest", "hair", "pad", [at(0.151, 1.094), at(0.246, 1.344),
    at(0.395, 1.556), at(0.489, 1.553)], 0.071, 1);
  f.box(k + ".cloth", "saddle", "paint", at(-0.053, 1.063), [0.47, 0.138, 0.479],
    { yaw, ...moving, taper: 0.83 });
  f.box(k + ".saddle", "seat", "pad", at(-0.037, 1.136), [0.372, 0.121, 0.38],
    { yaw, ...moving });
  for (const s of [-1, 1]) {
    const key = k + "." + s;
    const v = (t: number, h: number) => at(t, h, 0.103 * s);
    f.bar(key + ".ear", "profile", "timber", at(0.482, 1.521, 0.045 * s),
      at(0.526, 1.674, 0.079 * s), 0.044, { ...medium, taper: 0.17 });
    f.bar(key + ".eye", "inlay", "pad", at(0.547, 1.465, 0.077 * s),
      at(0.547, 1.465, 0.118 * s), 0.025, fine);
    f.strand(key + ".rein", "strand", "trim", [at(0.726, 1.372, s * 0.065),
      at(0.468, 1.225, 0.161 * s), at(0.126, 1.144, 0.167 * s)], 0.014, 0);
    // Paired knees have a fore/aft stagger even in the stander pose.
    const stride = p.flying ? 0.153 : 0.021;
    for (const leg of [-1, 1]) {
      const name = key + (leg === 1 ? ".front" : ".rear");
      const hip = leg * 0.297, knee = hip + stride * leg + s * 0.061;
      const ankle = hip + 1.62 * stride * leg + s * 0.06 - 0.054;
      const lower = 0.132 + (p.flying && leg === s ? 0.181 : 0);
      f.bar(name + ".joint", "leg", "timber", v(hip, 0.929), v(knee, 0.57), 0.098,
        { ...moving, taper: 0.62 });
      f.bar(name + ".shin", "leg", "timber", v(knee - 0.004, 0.603), v(ankle, lower),
        0.059, { ...moving, taper: 0.716 });
      f.bar(name + ".hoof", "shoe", "pad", v(ankle, lower + 0.033),
        v(ankle + 0.038, lower - 0.067), 0.055, { ...moving, taper: 1.273 });
    }
    f.box(key + ".saddleFlap", "saddle", "paint", at(-0.043, 0.974, 0.218 * s),
      [0.049, 0.271, 0.414], { yaw, ...medium });
    f.bar(key + ".stirrup", "rung", "trim", at(-0.02, 0.991, 0.213 * s),
      at(-0.02, 0.69, 0.279 * s), 0.019, fine);
    f.bar(key + ".rest", "rung", "trim", at(-0.12, 0.695, 0.278 * s),
      at(0.08, 0.695, 0.278 * s), 0.02, fine);
  }
}

/** @param f - Single workshop. @param p - Shape. @param i - Station index.
 * @param a - Base azimuth in radians. @param coach - Rigid chariot instead
 * of a jumping mount. @param high - Starts at the top of the stroke.
 * Use the moving roof beam and floor as actual pole sockets. The crown
 * stays fixed; the shaft never lifts along with its sliding brass collar. */
export function equip(f: Fixture, p: Plan, i: number, a: number, coach: boolean, high: boolean) {
  const x = Math.cos(a), z = Math.sin(a), r = p.radius - p.setback;
  const point: Point = (t, h, offset = 0) =>
    [(r + offset) * x - t * z, p.deck + h, (r + offset) * z + t * x];
  const name = "mount" + i, key = "table.station." + i, h = p.headroom;
  f.bar(key + ".arm", "beam", "metal", point(0, h, 0.72 - r), point(0, h, 0.26),
    [0.102, 0.082], moving);
  f.bar(key + ".organ", "lath", "paint", point(0, 0.208, 0.772 - r), point(0, h - 0.11, 0.772 - r),
    [0.043, 0.121], { yaw: a, ...medium });
  f.bar(key + ".brace", "brace", "trim", point(0, h - 0.71, 0.746 - r),
    point(0, h, 1.551 - r), 0.059, medium);
  if (coach) {
    carriage(f, p, name, point, a);
    return;
  }
  f.bar(key + ".guide", "post", "trim", point(0, -0.017), point(0, h + 0.013), 0.038, moving);
  f.bar(key + ".base", "collar", "metal", point(0, -0.008), point(0, 0.104),
    0.121, { ...medium, taper: 0.55 });
  const lifted: Point = (t, y, o) => point(t, y + (high ? p.stroke : 0), o);
  f.bar(name + ".slide", "collar", "trim", lifted(0, 0.57), lifted(0, 1.264), 0.063,
    { ...moving, bore: 0.75 });
  galloper(f, p, name, lifted, a);
}
