import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { chart, sides, type Kit, type Quality, type Survey } from "./sections";
import type { MttControls } from "./parameters";

/** @param p - Survey edits. @returns Centre and rise of the inclined intake.
 * The additional local rake is measured against the sloped archive stern. */
export function rearPlane(p: MttControls) {
  return {
    y: 3.74 + p.standHeight + 0.55 * (p.skirtRise - 4.17),
    z: -16.22 + 0.94 * (p.sternRake - 0.29),
    rake: 0.77 + p.sternRake - 0.29,
  };
}

/** @param m - Active writer. @param ref - Raked drawing.
 * @param quality - Close-up geometry. @param trace - Fixed proxy pass.
 * A solid surround fits the source rake. Unlike a decal, the aperture has
 * a real return, an inset bed and individually raised alloy bars. */
export function stern(m: Kit, ref: Survey, quality: Quality, trace: boolean) {
  const { p } = m;
  const { y, z, rake } = rearPlane(p);
  const w = p.grateWidth,
    d = p.grateInset;
  const n = Math.min(m.lod === 2 ? 8 : m.lod === 1 ? 14 : 31, p.grateBars);
  // U is lateral; V is measured vertically, not along the vehicle's slope.
  // Positive depth seats the metal into the stern. Negative depth projects aft.
  const point = (u: number, v: number, depth: number): Vec3 => [u, y + v, z + rake * v + depth];
  const pad = (
    x: number,
    v: number,
    width: number,
    height: number,
    start: number,
    end: number,
    paint: Paint,
    solid = false,
  ) => {
    const a = x - width / 2,
      b = x + width / 2,
      c = v - height / 2,
      e = v + height / 2;
    const rect = (depth: number) =>
      [point(a, c, depth), point(b, c, depth), point(b, e, depth), point(a, e, depth)] as const;
    const [l, r, t, q] = rect(start),
      [L, R, T, Q] = rect(end);
    const side = (normal: Vec3, A: Vec3, B: Vec3, C: Vec3, D: Vec3) => {
      m.face(paint, normal, A, B, C, D);
      if (trace && solid) m.contact.push(...A, ...B, ...C, ...A, ...C, ...D);
    };
    side([0, rake, -1], l, q, t, r);
    side([0, -rake, 1], L, R, T, Q);
    side([-1, 0, 0], l, L, Q, q);
    side([1, 0, 0], r, t, T, R);
    side([0, 1, 0], t, q, Q, T);
    side([0, -1, 0], l, r, R, L);
  };
  m.partId("hull.stern.surround", "frame");
  for (const k of [-1, 1]) {
    pad(k * (w / 2 + 0.085), 0, 0.17, 1.76, -d, 0.99, "gloss", true);
    pad(0, k * 0.951, w + 0.34, 0.142, -d, 0.99, "gloss", true);
  }
  m.partId("hull.stern.grate", "grille");
  pad(0, 0, w, 1.76, 0, 0.99, "joint", true);
  for (let j = 0; j < n; j++) {
    const x = w * ((j + 0.5) / n - 0.5);
    pad(x, 0, (0.476 * w) / n, 1.76, -0.068, 0, "strut");
    if (m.lod === 0 && quality !== "eco")
      pad(x - (0.125 * w) / n, 0, (0.116 * w) / n, 1.69, -0.085, -0.068, "gloss");
  }
  const print = chart(
    ref,
    2,
    -1,
    (name) => name === "hull.stern" || name.endsWith(".skirt") || name.endsWith(".fairing"),
  );
  for (const [k, id] of sides)
    for (const i of [0, 1]) {
      const x = k * (3.44 + 1.45 * i);
      m.partId(id + ".skirt.stern." + String(i), "latch");
      print(m, "trim", [x, 3.52], [1.33, 1.47], 0.028);
      print(m, "detail", [x, 3.52], [1.18, 1.27], 0.052);
      if (m.lod < 2) print(m, "inset", [x, 3.67], [0.69, 0.14], 0.076);
      if (m.lod === 0 && (quality === "high" || quality === "ultra"))
        for (let j = 0; j < 3; j++) print(m, "strut", [x, 3.05 + j * 0.094], [0.95, 0.042], 0.078);
    }
}
