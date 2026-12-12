import type { Draft, Mesh, V } from "../../human/mesh";
import { point } from "./expression";
import { type Face, type Level, bell, mix, ramp } from "./frame";

/** @param phase - Deterministic strand angle. @param v - Lower edge to root.
 * @returns Local fibre variation with a darker root. Use identical pigment
 * for chin and upper lip, preserving a visible boundary against the skin.
 */
function tone(phase: number, v: number): V {
  const shade = (1 + 0.21 * Math.sin(phase) + 0.11 * Math.cos(phase * 1.83)) * (1 - 0.22 * v);
  return [shade, shade, shade];
}

/**
 * @param m - Shared keratin batch.
 * @param f - Face proportions and grooming.
 * @param lod - Requested representation.
 * A continuous jaw apron starts under the chin and tapers upward toward
 * the sideburns. The upper boundary follows the moving mouth. The lower
 * edge lengthens most at the chin and falls off toward the jaw hinge.
 */
function chin(m: Mesh, f: Face, lod: Level): void {
  const p = f.p,
    close = p.beard === "stubble",
    goatee = p.beard === "goatee";
  const length = close ? 1.3 : 4 + 28 * p.beardLength;
  const width = goatee ? 36 : 69;
  const count = ([46, 28, 16] as const)[lod];
  /** @param s - Right-to-left angular fraction. @param v - Tip to root.
   * @returns The outer surface or the exact shared join with its return.
   */
  function sample(s: number, v: number): V {
    const t = 2 * s - 1,
      x = Math.abs(t),
      u = width * t;
    const phase = 108 * s + 0.85 * Math.sin(22 * s + v);
    const lip = f.mouth - 13 + 3.6 * bell(u, 8);
    const rim = goatee
      ? lip - 4 * x * x
      : lip + 42 * ramp((Math.abs(u) - 20) / 42) + 42 * ramp((Math.abs(u) - 55) / 14);
    const y = mix((goatee ? 4 : 2) + (goatee ? 4 : 39) * x ** 2, rim, v);
    const [a, , z] = f.skin(u, y);
    const root = ramp((1 - v) * 5) * ramp((1 - x) * 8);
    const tuft = 1 + 0.03 * Math.cos(phase);
    const growth = length * (1 - v) ** 1.7 * (1 - 0.64 * x * x) * root * tuft;
    const pile = (close ? 1.55 : 3.6 + 0.36 * growth) * root + 0.45;
    // Give the free end some width even close to the very narrow chin
    // rings. At the root the exact cheek mapping controls the attachment.
    return [a + t * (pile + 0.28 * growth), y - growth, z + pile * (1 - 0.46 * x * x)];
  }
  m.grid(count, ([10, 7, 4] as const)[lod], (s, v) => {
    const u = width * (s * 2 - 1);
    return point(m, f, sample(s, v), u, {}, tone(108 * s + 0.85 * Math.sin(22 * s + v), v));
  });
  // Carry the beard back under the chin. The growing fibres start
  // horizontally at the free tip and tuck into the submandibular pad.
  // Reversing the grid faces the underside toward -Y and the neck.
  m.grid(
    count,
    ([4, 2, 1] as const)[lod],
    (s, v) => {
      const t = s * 2 - 1,
        u = width * t;
      const [x, y, z] = sample(s, 0);
      const tuck = goatee ? 0.46 : 1;
      const sink = 11 + (goatee ? 6 : 30) * t * t;
      const at: V = [x * (1 - 0.04 * v), mix(y, sink, v * v), mix(z, 10 - 30 * t * t, v * tuck)];
      return point(m, f, at, u, {}, tone(108 * s, v));
    },
    false,
    true,
  );
}

/**
 * @param m - Facial hair batch.
 * @param f - Portrait frame.
 * @param lod - Requested representation.
 * Keep a philtral notch and leave the upper vermilion visible. Reuse the
 * upper lip's motion field so smiles carry the moustache with the mouth.
 */
function moustache(m: Mesh, f: Face, lod: Level): void {
  const p = f.p,
    close = p.beard === "stubble";
  const length = close ? 0 : 1 + 3.2 * p.beardLength;
  m.grid(([36, 22, 12] as const)[lod], ([5, 3, 2] as const)[lod], (s, v) => {
    const t = s * 2 - 1,
      a = Math.abs(t),
      u = t * (f.lips + 5 + length);
    const edge = ramp((a - 0.48) / 0.52);
    const bottom = f.mouth + 6.7 + 2 * f.p.lipVolume - (10 + length) * edge;
    const y = bottom + (7.4 + length - 2.9 * bell(t, 0.16) - 3.3 * a * a) * v;
    const [x, , z] = f.skin(u, y);
    const phase = 99 * s + 3 * v * t;
    const pile =
      0.65 +
      (close ? 0.69 : 1.18 + length) * (1 - v ** 2) * (1 - 0.31 * a) * (1 + 0.11 * Math.sin(phase));
    return point(m, f, [x, y, z + pile], u, { lip: 1, seal: 0.62 * (1 - v) }, tone(phase, v));
  });
}

/**
 * @param d - Current construction.
 * @param f - Face landmarks.
 * A clean-shaven recipe has no facial hair slots. The moustache remains
 * addressable separately on a full beard, stubble or a goatee.
 */
export function facialHair(d: Draft, f: Face): void {
  const style = f.p.beard;
  if (style === "none") return;
  const paint = style === "stubble" ? "stubble" : "hair";
  if (style !== "moustache") {
    d.part("beard", "facialHair", "head", f.pos(f.skin(0, 15)), paint, 2, (m, lod) => {
      chin(m, f, lod);
    });
  }
  d.part("moustache", "facialHair", "head", f.pos(f.skin(0, f.mouth + 11)), paint, 2, (m, lod) => {
    moustache(m, f, lod);
  });
}
