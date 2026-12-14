import { measured } from "../base/registration";
import { type Frame, type Side, along, loft, pair, panel, smooth } from "../body/frame";
import type { Mesh, Skin, V } from "../mesh";
import { expressions } from "./expression";
import { Face, type Level, mix } from "./frame";

/** @param lod - Installed rendering level.
 * @param y - Skull station in mm from the chin.
 * @returns Subdivisions around the rear of a skull ring. The chin return
 * and the broad nape together sample exactly the trunk's six panels. */
export const skullSteps = (lod: Level, y: number) => (y === 0 ? 2 : 4) * panel(lod);

/** @param f - Portrait in canonical mm. @param r - Body in reference mm.
 * @param y - Altitude measured from the chin. @param u - Rightward travel
 * across the back, from positive X to negative X over one half-turn.
 * @returns A continuous contour from the mandibular angle under the pinna
 * across the posterior neck. Below the hairline the Studio rear depth
 * includes the actual nape, unlike the previous free chin shell. */
function section(f: Face, r: Frame, y: number, u: number): V {
  const side = u <= 0.5 ? 1 : -1;
  const a = 2 * Math.min(u, 1 - u);
  if (a === 0) return f.skin(side * 70, y);
  const [, x, , , z] = f.ring(y);
  // At the chin and just above it, a transverse section is not elliptical:
  // it has a narrower anterior jaw followed by the sternomastoid and a
  // rounded nape. The 63.6 / 56.3 mm half widths come from the 1520 mm
  // horizontal Studio cuts. Preserve the authored muscle/fat deltas and the
  // existing long-neck trait, not a scale copy of the opposite endpoint.
  const w = r.p.femininity;
  // 51.96 mm is the neutral-frame radius (46 + 11*0.36 + 8*0.25).
  const girth = r.neck - (51.96 - 7 * w);
  // The Studio cut includes the forward-inclined trapezius. This rig
  // is upright: transfer breadth progressively above the hyoid instead
  // of retaining a low shelf as wide as the jaw. Compare in head units.
  const base = (r.neck * r.p.height) / (1760 * f.k);
  const width = mix(base + 1, (mix(63.6, 56.3, w) * 230) / 239 + girth, smooth(-4, 36, y));
  // The donor inclines forwards while this rig is upright. Ease into
  // that registration below the first common measurement at 14 mm.
  const rear = measured("portrait", w, 1, Math.max(7, y / 2)) - girth;
  // Blend into the vault above the angle of the jaw; the last row is
  // sampled directly on the same scalp surface that seats the hair.
  const skull = smooth(34, 78, y);
  const vault = f.shell((0.5 + u) * Math.PI, y);
  if (y >= 78) return vault;
  const t = a / 0.5;
  const inherited = mix(width, x, 0.6 * smooth(12, 60, y));
  // A broad donor nape can otherwise peek laterally past a narrowed
  // jaw at the junction, like a second little angle below the cheek.
  // Use the actual fitted contour here, not a width tied to one preset.
  // A broad neck still fits its collar; let the upper chart retain
  // the measured nape after merging with the cranial vault.
  const lowProfile = Math.max(base + 1, x - 0.9);
  const lateral = mix(Math.min(inherited, lowProfile), inherited, smooth(12, 48, y));
  const sagittal = -24;
  // Anterior and posterior portions meet with a tangent parallel to Z.
  // Keep both sides mirrored exactly, including the sagittal zero.
  const b = 0.5 * Math.PI * (t - 1);
  // Below the jaw the cross-section is a broad oval, not a pair of
  // corners. Above it the cheek and the ear meet nearly vertically.
  const arc = mix(1 - Math.max(0, 1 - t) ** 1.65, smooth(0, 1, t), smooth(0, 27, y));
  const flank: V =
    t < 1
      ? [side * mix(x, lateral, arc), y, mix(z, sagittal, t)]
      : [a === 1 ? 0 : side * lateral * Math.cos(b), y, mix(sagittal, rear, Math.sin(b))];
  return along(flank, vault, skull);
}

/** @param m - Current skin batch, shared with the face.
 * @param r - Dressed rest frame. @param lod - Distance level.
 * @param stations - Actual facial chart rows, not a second approximation.
 * @param root - Exact seam around the clothed or bare clavicle.
 * Weld three boundaries: the entire neckline, the mandible on each side
 * and the back of the skull. No closed tube enters a separate skull. */
export function cervical(
  m: Mesh,
  r: Frame,
  lod: Level,
  stations: readonly number[],
  root: (q: number, side: Side) => V,
) {
  const f = new Face(r.p);
  const ys = stations.filter((y) => y > 0 && y <= 78);
  const start = ys[0] ?? 0;
  if (!start) throw Error("Missing neck stations");
  const jaw = skullSteps(lod, 0),
    nape = skullSteps(lod, 230),
    n = jaw + nape;
  /** @param u - Azimuth fraction from temple to temple.
   * @param y - Facial station above the chin in sculpt millimetres.
   * @returns Surface point and head weight; the remainder follows the cervical joint. */
  function ring(u: number, y: number) {
    const at = section(f, r, y, u);
    const angular = 2 * Math.min(u, 1 - u);
    // Side vertices have to follow the jaw exactly. Spread the remaining
    // turn over the width and height of the nape instead of twisting one
    // horizontal row immediately below the base of the skull.
    const axial = 1 - 0.8 * smooth(0, 0.6, angular) * (1 - smooth(0, 70, y));
    return { at, axial };
  }
  // A small chin pad turns under the face. Bridge its back to the first
  // jaw ring, keeping the lower end cap and facial travel intact.
  /** @param u - Angular coordinate from left jaw to right jaw.
   * @returns A shallow return under the chin instead of the rear half
   * of a full ellipse: the throat must not pinch into the mandible. */
  function pad(u: number): V {
    const [, radius, , , side] = f.ring(start);
    const t = 1 - 2 * u;
    // Use a convex return: the centre lies just behind the small cap
    // and rolls backwards into the sides, never in front of the chin.
    const rise = Math.min(f.ring(0)[3] - 1.4 - side, 0.08 * radius);
    return [t * radius, start, side + rise * (1 - t ** 2)];
  }
  m.grid(jaw, 1, (u, v) => {
    const at = v ? pad(u) : f.shell((0.5 + u) * Math.PI, 0);
    return m.weld(f.pos(at), "head", expressions(f, at, u < 0.5 ? 70 : -70));
  });
  m.grid(nape, ys.length - 1, (u, v) => {
    const y = ys[Math.round(v * (ys.length - 1))];
    if (y === undefined) throw Error("Missing nape station");
    const { at, axial } = ring(u, y);
    return m.weld(
      f.pos(at),
      pair("cervical", "head", axial),
      expressions(f, at, u < 0.5 ? 70 : -70),
    );
  });
  // Reverse the inner half-moon under the jaw to complete one continuous
  // loop through the nape. At the centre of the throat the chin projects
  // forward; at the rear it instead flows into the skull base.
  const rows = (
    [
      [0, 0.16, 0.35, 0.54, 0.65, 0.75, 0.83, 0.9, 1],
      [0, 0.28, 0.52, 0.68, 0.8, 1],
      [0, 0.43, 0.77, 1],
    ] as const
  )[lod];
  loft(m, n, rows, (u, v) => {
    const side = u <= 0.5 ? 1 : -1;
    const q = 2 * Math.min(u, 1 - u);
    const bottom = root(q, side);
    if (v === 0) return m.weld(bottom, "chest");
    const i = Math.round((q * n) / 2);
    const inner = i <= jaw / 2;
    const a = inner ? 0.5 - (side * i) / jaw : 0.5 - (side * (n / 2 - i)) / nape;
    const { at, axial } = inner ? { at: pad(a), axial: 1 } : ring(a, start);
    const top = f.pos(at);
    if (v === 1) return m.weld(top, pair("cervical", "head", axial));
    // The chart under the jaw fans out toward the shoulders. A
    // linear XYZ loft shrinks the throat as its angular chart rotates
    // and cuts two diagonal ridges into it. Interpolate in polar space
    // around the neck axis, drawing the chin forward only near the top.
    const baseZ = (-22 * r.p.height) / 1760;
    const endZ = -24 * f.k * f.depth;
    const a0 = Math.atan2(Math.abs(bottom[0]), bottom[2] - baseZ);
    const a1 = Math.atan2(Math.abs(top[0]), top[2] - endZ);
    const angle = mix(a0, a1, smooth(0, 1, v));
    const rad0 = Math.hypot(bottom[0], bottom[2] - baseZ);
    const rad1 = Math.hypot(top[0], top[2] - endZ);
    const throat = mix(smooth(0, 1, v), v ** 4, smooth(0, 0.85, Math.cos(a1)));
    const radius = mix(rad0, rad1, throat);
    const pos: V = [
      side * radius * Math.sin(angle),
      mix(bottom[1], top[1], v),
      mix(baseZ, endZ, smooth(0, 1, v)) + radius * Math.cos(angle),
    ];
    // Blend to each meridian's actual target, not just to the helper:
    // a head turn should pull the skin under the chin progressively.
    const reach = smooth(0.18, 1, v);
    const neck = smooth(0, 0.52, v);
    const weights: Skin = [
      ["chest", (1 - neck) * (1 - reach)],
      ["neck", neck * (1 - reach)],
      ["cervical", reach * (1 - axial)],
      ["head", reach * axial],
    ];
    const offsets = expressions(f, at, side * 70);
    for (const [key, delta] of Object.entries(offsets))
      offsets[key] = along([0, 0, 0], delta, smooth(0.1, 1, v));
    return m.weld(pos, weights, offsets);
  });
}
