import type { Vec3 } from "@scenurgy/contracts";
import type { HangarControls } from "../controls";
import type { Masonry } from "../surface";

/** @param c - Vault section. @param t - Signed half-span fraction.
 * @returns Crown ordinate. The exponent varies the profile continuously
 * from nearly straight haunches to a broad crown; endpoints never move. */
export const crown = (c: HangarControls, t: number) =>
  c.spring + c.rise * (1 - Math.abs(t) ** c.archPower);

/** @param w - Active section. @param id - Bay address. @param z - Start.
 * @param end - End. @param bottom - Drop below intrados. @param top -
 * Extrados offset. @param rib - Detail the face with a lighter soffit.
 * The shared 24-chord arch is structural, so contact and all mating end faces
 * stay invariant; even far geometry must line up with a nearer neighbour. */
function strip(
  w: Masonry,
  id: string,
  z: number,
  end: number,
  bottom: number,
  top: number,
  rib: boolean,
) {
  const c = w.c,
    half = c.span / 2;
  const at = (i: number, h: number, s: number): Vec3 => [
    (i / 12 - 1) * half,
    crown(c, i / 12 - 1) + h,
    s,
  ];
  for (let i = 0; i < 24; i++) {
    const a = at(i, -bottom, z),
      b = at(i + 1, -bottom, z),
      d = at(i + 1, -bottom, end),
      e = at(i, -bottom, end),
      A = at(i, top, z),
      B = at(i + 1, top, z),
      D = at(i + 1, top, end),
      E = at(i, top, end);
    w.face(id, rib ? "cap" : "shadow", a, b, d, e, true);
    if (!rib) w.face(id, "stone", A, E, D, B, true);
    // Rear and front fascias are both exposed on the freestanding kit. Roof
    // slabs use a common vertical datum and only meet along their end seams.
    w.face(id, "stone", a, A, B, b, true);
    w.face(id, "stone", d, D, E, e, true);
    if (i === 0) w.face(id, "shadow", e, E, A, a, true);
    if (i === 23) w.face(id, "shadow", b, B, D, d, true);
  }
}
/** @param w - Writer. @param id - Fixed station. @param side - Plan X sign.
 * @param z - Centre of the stone pier. The pedestal carries a projecting
 * shelf and a pair (or bank) of round pilasters. Lamps are separate optical
 * occurrences; removing all lamps never removes the load-bearing shafts. */
function pier(w: Masonry, id: string, side: number, z: number) {
  const c = w.c,
    h = c.spring - c.ribDrop,
    base = h * 0.22,
    top = h * 0.83,
    x = (side * c.span) / 2;
  w.section = side > 0 ? "east" : "west";
  const p = (inset: number, y: number, along = 0): Vec3 => [x - side * inset, y, z + along];
  w.box(id + ".pier", "stone", p(0, h / 2), [1.55, h, c.pier], 0, true);
  w.box(id + ".plinth", "shadow", p(0, 0.48), [1.83, 0.96, c.pier + 0.25], 0, true);
  w.box(id + ".impost", "stone", p(0, (h + c.spring) / 2), [1.58, c.spring - h, c.pier], 0, true);
  w.box(id + ".shelf", "cap", p(0.98, base - 0.21), [0.94, 0.42, c.pier * 0.96]);
  w.box(id + ".capital", "cap", p(0.98, (top + h) / 2), [0.86, h - top, c.ribWidth]);
  if (w.lod !== 2) {
    w.box(
      id + ".corbel",
      "shadow",
      p(0.92, base - 0.66),
      [0.5, 0.48, c.pier * 0.89],
      0,
      false,
      0.54 * side,
    );
    for (const sign of [-1, 1]) {
      const foot = id + ".guard." + (sign < 0 ? "a" : "b");
      const axis = sign * (c.pier / 2 + 0.08);
      w.tube(foot, "edge", p(0.89, 0, axis), p(0.89, 1.08, axis), 0.11);
      w.tube(foot + ".cap", "gold", p(0.89, 1.08, axis), p(0.89, 1.15, axis), 0.13);
    }
  }
  // 85% of the face is allotted to round fluting. Radius leaves a visible
  // joint even on narrow piers, and caps the one-shaft variant at shelf depth.
  const spacing = (0.85 * c.pier) / c.flutes,
    r = Math.min(0.32, spacing * 0.39);
  for (let j = 0; j < c.flutes; j++) {
    const dz = (j - (c.flutes - 1) / 2) * spacing,
      key = id + ".shaft." + String(j);
    const q = (y: number) => p(1.07, y, dz);
    w.tube(key, "shaft", q(base), q(top), r, undefined, false);
    if (w.lod !== 2)
      for (const y of [base, top - 0.19])
        w.tube(key + (y === base ? ".foot" : ".neck"), "collar", q(y), q(y + 0.19), r * 1.12);
  }
  for (let j = 0; j < c.lights; j++) {
    const y = base + ((top - base) * (j + 0.5)) / c.lights,
      lamp = id + ".sconce." + String(j);
    const hLamp = Math.min(c.lampLength, (0.88 * (top - base)) / c.lights);
    w.box(lamp + ".arm", "shaft", p(1.44, y), [1.36, 0.19, 0.18]);
    w.tube(lamp + ".glass", "pearl", p(2.09, y - hLamp / 2), p(2.09, y + hLamp / 2), 0.155);
    if (w.lod !== 2) w.tube(lamp + ".band", "shaft", p(2.09, y - 0.115), p(2.09, y + 0.115), 0.176);
    if (w.lod === 0)
      for (const sign of [-1, 1]) {
        const q = y + sign * (hLamp / 2 - 0.09);
        w.tube(
          lamp + (sign < 0 ? ".base" : ".tip"),
          "shaft",
          p(2.09, q - 0.012),
          p(2.09, q + 0.012),
          0.162,
          12,
          false,
        );
      }
  }
  if (w.lod === 0) {
    for (let j = 1; j < Math.ceil(c.spring / 1.45); j++) {
      const y = (j * c.spring) / Math.ceil(c.spring / 1.45);
      w.box(id + ".courses", "shadow", p(0, y), [1.562, 0.021, c.pier + 0.012]);
    }
  }
}
/** @param w - Worker-local batcher. @param id - Unique bay occurrence.
 * @param z - Bay midpoint. @param terminal - Own the last rib only at the
 * end of the train. Half-open ownership prevents double piers on internal seams. */
export function vaultBay(w: Masonry, id: string, z: number, terminal: boolean) {
  const c = w.c,
    a = z - c.pitch / 2,
    b = z + c.pitch / 2;
  w.section = "roof";
  strip(w, id + ".vault", a, b, 0, 0.48, false);
  for (const line of terminal ? [a, b] : [a]) {
    const root = id + (line === a ? ".aft" : ".fore");
    w.section = "roof";
    strip(w, root + ".arch", line - c.ribWidth / 2, line + c.ribWidth / 2, c.ribDrop, 0, true);
    for (const side of [-1, 1]) pier(w, root + (side > 0 ? ".east" : ".west"), side, line);
  }
}
