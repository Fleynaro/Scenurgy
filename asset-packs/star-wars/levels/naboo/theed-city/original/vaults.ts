import type { Vec3 } from "@scenurgy/contracts";
import { Jig, type Mason } from "../kit";

/** Arch spandrel lining. The original piers and lintel stay structural;
 * this is the carved stone underneath their stepped cutting allowance.
 * All dimensions are local metres; +Z faces the weather. */
export function soffit(
  k: Mason,
  f: Jig,
  id: string,
  r: number,
  rise: number,
  edge: number,
  skin: number,
  depth: number,
  segments: number,
) {
  const at = (i: number, offset: number, z: number) => {
    const a = (Math.PI * i) / segments;
    return f.p(-(r + offset) * Math.cos(a), (rise + offset) * Math.sin(a), z);
  };
  const normal = (i: number): Vec3 => {
    const a = (Math.PI * i) / segments,
      x = Math.cos(a) / r,
      y = -Math.sin(a) / rise,
      d = Math.hypot(x, y);
    return [(x * f.co) / d, y / d, (-x * f.si) / d];
  };
  // Recess inner face slightly. The bevel casts a real line in daylight.
  const front = skin,
    back = -depth - skin,
    bevel = Math.min(edge * 0.23, skin * 0.82);
  for (let i = 0; i < segments; i++) {
    const j = i + 1,
      n = normal(i),
      m = normal(j);
    const a = at(i, 0, back),
      b = at(j, 0, back),
      c = at(j, 0, front - bevel),
      d = at(i, 0, front - bevel);
    const A = at(i, edge, back),
      B = at(j, edge, back),
      C = at(j, edge, front),
      D = at(i, edge, front);
    const u = at(i, bevel, front),
      v = at(j, bevel, front);
    k.face(id + ".soffit", "vault", "rib", a, b, c, d, false, [n, m, m, n]);
    k.face(id + ".bevel", "border", "column", d, c, v, u);
    k.face(id + ".face", "arch", "rib", u, v, C, D);
    k.face(id + ".back", "arch", "rib", a, A, B, b);
    k.face(id + ".bed", "vault", "rib", A, D, C, B);
    if (i === 0) {
      k.face(id + ".stop", "impost", "rib", a, d, D, A);
      k.face(id + ".stop", "impost", "rib", d, u, D);
    }
    if (j === segments) {
      k.face(id + ".stop", "impost", "rib", b, B, C, c);
      k.face(id + ".stop", "impost", "rib", c, C, v);
    }
  }
}

/** Two water rotundas share an octagonal plan. Their straight elevations
 * have 144u lights, while the oblique corner lights are only 88u wide.
 * Setting the spring line independently for each preserves the jambs.
 * Outside Near only the structural courses are needed.
 * The arch keys are well above the traversable clearance envelope. */
export function pavilion(k: Mason, center: Jig, id: string, units: number, projection: number) {
  if (k.c.lod !== 0 || k.detail <= 1) return;
  const overhang = Math.min(6 / units, projection);
  for (let i = 0; i < 8; i++) {
    const corner = i % 2 === 1;
    const course = new Jig(center.at, center.yaw + (i * Math.PI) / 4);
    const outer = corner ? 243 : 248,
      inner = corner ? 181 : 176;
    const spring = corner ? 223 : 236;
    // The cardinal opening rises to y=287, inset from the 296u cap.
    // Its elliptical haunch sits below the 45-degree rough cut:
    // 236 + hypot(72,51) < 328. Cladding cannot pinch the lower jamb.
    soffit(
      k,
      course.move(0, spring / units, outer / units),
      id + ".bay" + i,
      (corner ? 43 : 72) / units,
      (corner ? 54 : 51) / units,
      (corner ? 20 : 18) / units,
      overhang,
      (outer - inner) / units,
      k.detail > 1.6 ? 22 : 14,
    );
  }
}
