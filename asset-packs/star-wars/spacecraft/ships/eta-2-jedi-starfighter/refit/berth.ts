import type { Vec3 } from "@scenurgy/contracts";
import { astromechAnchor, astromechBay } from "../../../shared/astromech-well";
import type { Eta2Controls } from "../parameters";
import type { Metal, Put } from "../surfaces";
import { add, cross, mul, sub, up } from "../surfaces";

const { halfWidth: w, halfLength: d, depth } = astromechBay;
/** @param p - Shoulder choice. @returns Unscaled (+Y up, +Z bow) rim centre.
 * Use a full standard-width cassette even on the narrowest wings. The
 * opposite cheek stays unobstructed for a pilot approaching the raised lid. */
export const wellLip = (p: Eta2Controls): Vec3 => [p.portSocket ? -1.219 : 1.219, 1.002, 0.045];

/** @param sheet - Original planar patch. @param axis - X or Z.
 * @param edge - Cutting plane. @param sign - Half-space containing the well.
 * @returns Both ordered polygon fragments; intersections use the very same
 * 3D point so the sloping wing, enamel and seams cannot step at the cut. */
function partition(sheet: readonly Vec3[], axis: 0 | 2, edge: number, sign: number) {
  const inside: Vec3[] = [],
    outside: Vec3[] = [];
  let a = sheet.at(-1);
  if (a)
    for (const b of sheet) {
      const da = sign * (a[axis] - edge),
        db = sign * (b[axis] - edge);
      if (da * db < 0) {
        const split = add(a, mul(sub(b, a), da / (da - db)));
        inside.push(split);
        outside.push(split);
      }
      if (db >= 0) inside.push(b);
      if (db <= 0) outside.push(b);
      a = b;
    }
  return { inside, outside };
}

/** @param s - Two-pass writer. @param lip - Selected cassette centre or undefined for intact skin.
 * @param out - Orientation hint. @param a - First corner. @param b - Next.
 * @param c - Third. @param e - Final corner.
 * Subtract a single convex cut from a planar skin. Emit the outer piece at
 * each plane and carry only the inside forward; never double-draw a corner.
 * No shader discard, hidden bottom sheet or seal across the droid's feet. */
export function skin(
  s: Metal,
  lip: Vec3 | undefined,
  out: Vec3,
  a: Vec3,
  b: Vec3,
  c: Vec3,
  e: Vec3,
) {
  let poly = [a, b, c, e];
  if (
    !lip ||
    poly.every((v) => v[2] <= lip[2] - d) ||
    poly.every((v) => v[2] >= lip[2] + d) ||
    poly.every((v) => v[0] <= lip[0] - w) ||
    poly.every((v) => v[0] >= lip[0] + w)
  ) {
    s.sheet(out, a, b, c, e);
    return;
  }
  for (const [axis, radius] of [
    [0, w],
    [2, d],
  ] as const)
    for (const sign of [-1, 1]) {
      const { inside, outside } = partition(poly, axis, lip[axis] - sign * radius, sign);
      const first = outside[0];
      if (first)
        for (let i = 2; i < outside.length; i++) {
          const u = outside[i - 1],
            v = outside[i];
          // Sliders may put a seam edge exactly on the lip. Do not emit
          // collinear fans or sub-micron float32 triangles in that case.
          if (u && v && Math.hypot(...cross(sub(u, first), sub(v, first))) > 1e-8)
            s.sheet(out, first, u, v);
        }
      poly = inside;
      if (poly.length < 3) return;
    }
}

/** @param p - Cassette side and optional service shutter.
 * @param put - Stable semantic owners. The underside is a separate cradle,
 * deep enough for the legs. Its contact plate is also the attachment datum. */
export function berth(p: Eta2Controls, put: Put) {
  const lip = wellLip(p),
    floor = astromechAnchor(lip, 1);
  put("socket", "socket", p.portSocket ? "port" : "starboard", floor, "joint", (s) => {
    s.box(sub(floor, mul(up, 0.022)), [2 * w + 0.04, 0.044, 2 * d + 0.04]);
  });
  put("socket.shell", "panel", "socket", sub(lip, mul(up, depth / 2)), "metal", (s) => {
    for (const sign of [-1, 1]) {
      s.box(add(floor, [sign * (w + 0.01), depth / 2, 0]), [0.02, depth, 2 * d]);
      s.box(add(floor, [0, depth / 2, sign * (d + 0.01)]), [2 * w + 0.04, depth, 0.02]);
    }
  });
  // Fair each end of the drop tank into the wing, rather than exposing
  // a rectangular box. Keep strips outside the opening at both ends.
  for (const sign of [-1, 1]) {
    const root = sign < 0 ? "socket.rearCowl" : "socket.noseCowl";
    const pt = (x: number, t: number): Vec3 =>
      add(floor, [x * (0.442 + 0.024 * t), -0.033 + 0.588 * t, sign * (d + 0.021 + 0.205 * t)]);
    put(root, "panel", "socket", pt(0, 0.5), "body", (s) => {
      s.sheet([0, -1, sign], pt(-1, 0), pt(1, 0), pt(1, 1), pt(-1, 1));
      for (const k of [-1, 1])
        s.sheet([k, 0, 0], pt(k, 0), pt(k, 1), add(floor, [k * 0.46, 0.555, sign * d]));
    });
    put(
      root + ".edge",
      "stripe",
      root,
      pt(0, 0.57),
      "enamel",
      (s) => {
        const dx: Vec3 = [0, 0, sign * 0.004];
        s.sheet(
          [0, -1, sign],
          add(pt(-0.76, 0.13), dx),
          add(pt(0.76, 0.13), dx),
          add(pt(0.84, 0.93), dx),
          add(pt(-0.84, 0.93), dx),
        );
      },
      1,
    );
  }
  // A shallow keyed lip, not a placeholder head. Leave the complete
  // 870×620 mm path open even when the model has no resident.
  put("socket.seal", "seal", "socket", lip, "shadow", (s) => {
    for (const sign of [-1, 1]) {
      s.box(add(lip, [sign * (w + 0.016), -0.026, 0]), [0.032, 0.052, 2 * d]);
      s.box(add(lip, [0, -0.026, sign * (d + 0.016)]), [2 * w + 0.064, 0.052, 0.032]);
    }
  });
  for (const sign of [-1, 1]) {
    const id = sign < 0 ? "socket.aft" : "socket.fore",
      centre = add(lip, [0, -0.023, sign * (d + 0.035)]);
    put(
      id,
      "insert",
      "socket",
      centre,
      "inset",
      (s) => {
        s.box(centre, [0.786, 0.045, 0.012]);
        for (const i of [-1, 1])
          s.box(add(centre, [i * 0.321, 0.018, -sign * 0.021]), [0.087, 0.022, 0.04]);
      },
      1,
    );
  }
  if (p.cover)
    put("socket.cover", "cover", "socket", lip, "body", (s) => {
      s.box(lip, [2 * w + 0.008, 0.026, 2 * d + 0.008]);
    });
}

/** @param p - Fitted shoulder. @param put - Separate optical owners.
 * A removable cap bridges the square maintenance opening only AFTER the
 * resident is seated. Its rolled inner edge stays above the R8 shoulders;
 * a 270 mm inside radius leaves >260 mm at the coarsest polygon apothem.
 * The four outer corners meet the top seal, not a floating disc. */
export function retainer(p: Eta2Controls, put: Put) {
  const lip = wellLip(p),
    top = add(lip, [0, 0.109, 0]);
  put("socket.collar", "rim", "socket", top, "body", (s) => {
    const segments = s.n(24, 20, 16);
    const section = (i: number) => {
      // Sample equally on each edge of the rectangle so corners are exact.
      // The angular spacing on the circle is independent, minimising the
      // worst loss of clearance to a rotating dome on a low-detail model.
      const side = (4 * i) / segments,
        f = 2 * (side % 1) - 1,
        edge = Math.floor(side) % 4;
      const a = (i / segments - 0.125) * 2 * Math.PI;
      return {
        heel: add(lip, [
          (edge === 0 ? 1 : edge === 1 ? -f : edge === 2 ? -1 : f) * (w + 0.033),
          0.001,
          (edge === 0 ? f : edge === 1 ? 1 : edge === 2 ? -f : -1) * (d + 0.033),
        ]),
        shoulder: add(top, [0.371 * Math.cos(a), -0.008, 0.31 * Math.sin(a)]),
        bore: add(top, [0.27 * Math.cos(a), 0, 0.27 * Math.sin(a)]),
      };
    };
    let a = section(0);
    for (let i = 1; i <= segments; i++) {
      const b = section(i);
      s.sheet(up, a.heel, b.heel, b.shoulder, a.shoulder);
      s.sheet(up, a.shoulder, b.shoulder, b.bore, a.bore);
      a = b;
    }
  });
  put("socket.gasket", "seal", "socket.collar", top, "shadow", (s) => {
    s.ring(add(top, [0, 0.002, 0]), [1, 0, 0], [0, 0, -1], 0.293, 0.27, s.n(24, 20, 16));
  });
}
