import type { Draft } from "../mesh";
import { point } from "./expression";
import { type Face, type Side, bell } from "./frame";

/**
 * @param d - Construction receiver.
 * @param f - Current landmarks.
 * @param side - Anatomical sign.
 * A rolled helix encircles a darker concha. The cup faces outward and
 * forward. Taper its lower lobe and rotate the upper tip back toward the
 * occiput rather than scaling a circular outline into an ellipse.
 */
export function ear(d: Draft, f: Face, side: Side): void {
  const r = f.ring(98)[1],
    k = 0.82 + 0.36 * f.p.earSize;
  // Keep the lobule close to the jaw. A modest outward cant makes
  // the upper helix more visible in front view than the lower lobe.
  const spread = 0.24 + 0.42 * f.p.earAngle;
  const id = side > 0 ? "ear.left" : "ear.right";
  d.part(id, "ear", "head", f.pos([side * r, 98, -4]), "skin", 2, (m, lod) => {
    m.grid(
      ([24, 16, 9] as const)[lod],
      ([15, 9, 5] as const)[lod],
      (s, v) => {
        const a = s * Math.PI * 2,
          angle = Math.PI * v;
        const w = Math.sin(angle),
          x = w * Math.cos(a),
          y = w * Math.sin(a);
        const bowl = bell(x + 0.17, 0.39) * bell(y + 0.09, 0.54);
        const relief = 5.7 * bell(w - 0.86, 0.11) - 4 * bowl + 3.4 * bell(w - 0.52, 0.11);
        const h = -6 * Math.cos(angle) + (v > 0.5 ? relief : 0);
        const lobe = 1 + 0.26 * y;
        const u = side * (r + k * (0.4 + 1.6 * y + 13.4 * x * spread * lobe + 0.69 * h));
        const z = -3 + k * (-13 * x * lobe - 5 * y + spread * h);
        const shade = v > 0.5 ? 1 - 0.46 * bowl - 0.32 * bell(w - 0.71, 0.12) : 0.91;
        const at = f.pos([u, 98 + 29 * k * y, z]);
        return m.weld(at, "head", {}, [shade, 0.87 * shade, 0.82 * shade]);
      },
      true,
      side < 0,
    );
  });
}

/**
 * @param d - Construction receiver.
 * @param f - Current landmarks.
 * @param side - Anatomical sign.
 * A dark oval on the underside of each ala approximates its recess. The
 * same displacement field as the bridge carries it through nose sneers.
 */
export function nostril(d: Draft, f: Face, side: Side): void {
  const id = side > 0 ? "nose.left" : "nose.right";
  const u0 = side * 9.3 * f.nose + 1.02 * f.p.asymmetry,
    y0 = f.tip - 6;
  d.part(id, "nostril", "nose", f.pos(f.skin(u0, y0)), "recess", 2, (m, lod) => {
    m.grid(
      ([16, 10, 7] as const)[lod],
      ([2, 1, 1] as const)[lod],
      (s, v) => {
        const angle = 2 * Math.PI * s,
          x = Math.cos(angle) * v;
        // The nostril narrows into the sidewall. An arched roof and
        // warmer alar rim soften the transition into the shaded recess.
        const u = u0 + 4.28 * f.nose * x,
          y = y0 + 1.66 * Math.sin(angle) * v + side * 0.58 * x - 0.85 * x * x;
        const [a, , z] = f.skin(u, y);
        const edge = 1.4 + 5.9 * v ** 4;
        return point(m, f, [a, y, z + 0.84 + lod * 0.59], u, {}, [edge, edge * 0.79, edge * 0.77]);
      },
      true,
      true,
    );
  });
}
