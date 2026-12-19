import { section as armSection } from "../human/body/arms";
import { frame, mix, prefix, smooth, type Frame, type Side } from "../human/body/frame";
import { legSection } from "../human/body/legs";
import { bottomCut, sleeveCut } from "../human/body/parameters";
import { axialSkin, topEase, trunkPoint } from "../human/body/trunk";
import type { Draft, Pigment, Skin, V } from "../human/mesh";
import { headHeight, type Human } from "../human/parameters";
import { blade, offset } from "./body-growth";
import { tail } from "./body-tail";
import type { Traits } from "./traits";

export { speciesBodyTypes } from "./vocabulary";

/** Existing Species sweeps can be reused on other anatomies. Pass exact
 * anchors on the new surface, not a second procedural skeleton or torso.
 * Back and sacrum use reference mm, exposed limbs world-space metres. */
export interface BodyRegistration {
  readonly sacrum?: V;
  /** @param v - Spinal station. @returns Surface and joint ownership. */
  back(v: number): readonly [V, Skin];
  /** @param side - Anatomical side. @param arm - Forearm or shin.
   * @param u - Azimuth in turns. @param v - Segment station.
   * @returns Surface location in metres and its weights. */
  limb(side: Side, arm: boolean, u: number, v: number): readonly [V, Skin];
}

/** @param p - Fitted body with stature in metres.
 * @param t - Admitted colour and relief responses, each in [0,1].
 * @returns A bind-space colour field, or undefined for plain skin.
 * Sampling a single continuous field on welded skin keeps marks attached
 * through joint motion. No pigment mesh, extra material or UV seam. */
export function bodyPigment(p: Human, t: Traits): Pigment | undefined {
  if (!(t.stripes || t.spots || t.scales || t.fur)) return;
  const mm = 1760 / p.height;
  const chin = (p.height - headHeight(p)) * mm;
  return ([px, py, pz], skin) => {
    if (skin === "head") return [1, 1, 1];
    // Fold the pattern about the sagittal plane. A 107 mm wavelength
    // resolves two to three bands on a forearm. Warp by X and Z so they
    // wrap the limb obliquely, with staggered ends on chest and belly.
    const x = Math.abs(px) * mm,
      y = py * mm,
      z = pz * mm;
    const a = 0.059 * y + 0.021 * x + 0.89 * Math.sin(z * 0.039 + y * 0.012);
    const flank = smooth(24, 125, x);
    const stripe = t.stripes * flank * smooth(0.04, 0.83, Math.cos(a));
    // Three oblique waves intersect in isolated flecks. A separate
    // staggered banding pattern suggests overlapping scales.
    const b = 0.077 * x - 0.033 * z + Math.sin(a);
    const c = 0.068 * z + 0.022 * y;
    const cell = Math.cos(a * 1.38) + Math.cos(b) + Math.cos(c);
    const spot = t.spots * smooth(1.2, 2.43, cell);
    const scales = t.scales * (0.5 + 0.5 * Math.sin(1.62 * a + 0.7 * Math.cos(b)));
    // Lighter central belly and throat, darker mottling on the flanks.
    // Fade the last 60 mm into the independently drawn head complexion.
    const pale = (1 - flank) * smooth(0, 84, z) * Math.max(t.scales, t.fur);
    const dark = Math.max(0.85 * stripe, 0.78 * spot, 0.35 * scales);
    const shade = 1 + smooth(chin, chin - 60, y) * (0.45 * pale - dark);
    return [shade, shade, shade];
  };
}

/** @param d - Inventory containing the common torso.
 * @param r - Fitted frame. @param amount - Normalized sail height.
 * @param registration - Optional attachment chart.
 * A narrow, closed median sail follows the actor's true back profile.
 * The web and the five spines have separate opaque slots. Shorter spines
 * at the lower back support the same envelope as its taller shoulder end. */
function dorsal(d: Draft, r: Frame, amount: number, registration?: BodyRegistration) {
  // The sail spans trunk stations 245–635, above the tallest waistband
  // and below the neck turn. A cropped tank begins at station 333.
  const station = (v: number) => mix(245, 635, v);
  /** @param v - Fraction along the spine.
   * @returns Back surface in reference mm, with the current cloth allowance. */
  function back(v: number) {
    if (registration) return registration.back(v)[0];
    const t = station(v);
    const ease = r.p.top === "tank" ? topEase(r) * smooth(333, 350, t) : topEase(r);
    return trunkPoint(r, 1, t, ease);
  }
  const weights = (v: number) =>
    registration?.back(v)[1] ?? axialSkin(station(v), 1, 1, r.legacyRig);
  // Five scallops span the web. Their peaks are at the same stations
  // as the individual rays. Reach in reference mm is greatest at v≈0.65.
  const depth = (v: number) =>
    (13 + 124 * amount) *
    Math.sin(Math.PI * v) *
    (0.46 + 0.92 * v) *
    (0.94 - 0.06 * Math.cos(10 * Math.PI * v));
  d.part("dorsalFin", "DorsalFin", "torso", r.point(back(0.5)), "secondary", 2, (m, l) => {
    m.grid(
      ([12, 8, 6] as const)[l],
      ([40, 20, 10] as const)[l],
      (u, v) => {
        const [, y, z] = back(v);
        const a = u * 2 * Math.PI;
        const q = (1 - Math.cos(a)) / 2;
        // Use a 12 mm buried keel and a thin trailing edge. The upper
        // half of the web leans toward the waist. Close both tips inside
        // the back so shirt folds cannot open a gap at either end.
        // sin(pi) has a tiny floating-point residue. Explicit zero
        // makes all meridians share one true pole on the midline.
        const f = v === 1 ? 0 : Math.sin(Math.PI * v);
        const x = (5 + 8 * amount) * Math.sin(a) * f * (1 - 0.68 * q);
        const h = f === 0 ? 0 : depth(v) * q;
        const at = r.point([x, y - 0.25 * h, z + 12 * (1 - q * f) - h]);
        const tint = 0.63 + 0.49 * q;
        return m.weld(at, weights(v), {}, [tint, tint, tint]);
      },
      true,
    );
  });
  for (let i = 0; i < 5; i++) {
    const v = (i + 0.5) / 5;
    const [, y, z] = back(v);
    const height = depth(v);
    const root = r.point([0, y, z + 8]);
    const tip = r.point([0, y - 0.25 * height, z - height - 7 * amount]);
    const width = ((4 + 8 * amount) * r.p.height) / 1760;
    d.part("dorsalFin.ray" + String(i + 1), "FinRay", "dorsalFin", root, "marking", 1, (m, l) => {
      blade(m, l, root, tip, [1, 0, 0], [width, width * 0.72], [0, width * 0.54, 0], weights(v));
    });
  }
}

/** @param d - Body inventory. @param r - Body dimensions.
 * @param t - Optional coat and scale weights. @param s - Anatomical side.
 * @param arm - Attach to the exposed forearm, otherwise the shin.
 * @param registration - Optional attachment chart.
 * All anchors use the same chart and bone blend as the underlying skin.
 * Keep the stations between 1.19 and 1.61, beyond the joint bend and
 * above even the tallest boot or most generous glove cuff. */
function fringe(
  d: Draft,
  r: Frame,
  t: Traits,
  s: Side,
  arm: boolean,
  registration?: BodyRegistration,
) {
  const parent = prefix(s) + (arm ? "Forearm" : "Shin");
  const section = arm ? armSection : legSection;
  const unit = r.p.height / 1760;
  for (const tuft of [true, false]) {
    const weight = tuft ? t.fur : t.scales;
    if (weight < 0.005) continue;
    // Fur trails back and down. Broader, overlapping plates lie on the
    // forward face of the limb and rise like fish scales. Small shifts
    // in azimuth break up the outline without changing feature identity.
    for (let i = 0; i < (tuft ? 3 : 4); i++) {
      const u = (tuft ? 0.32 : 0.115) + 0.022 * Math.sin(i * 3.7);
      const v = 1.19 + i * 0.14;
      const [at, skin] = registration?.limb(s, arm, u, v) ?? section(r, s, u, v, 0);
      const a = u * Math.PI * 2;
      const out: V = [s * Math.sin(a), 0, Math.cos(a)];
      const tangent: V = [s * Math.cos(a), 0, -Math.sin(a)];
      const growth = (0.2 + 0.8 * weight) * unit * (1 - i * 0.078);
      const root = offset(at, out, -8 * unit);
      const tip = offset(
        offset(at, out, growth * (tuft ? 38 : 15)),
        [0, -1, 0],
        growth * (tuft ? 78 : 49),
      );
      const id = parent + (tuft ? ".tuft" : ".scute") + String(i + 1);
      const last = i === 0 && tuft ? 2 : i % 2 === 0 ? 1 : 0;
      d.part(id, tuft ? "FurTuft" : "Scute", parent, at, tuft ? "fur" : "marking", last, (m, l) => {
        const bow = offset([0, 0, 0], out, growth * (tuft ? 9 : 3));
        blade(m, l, root, tip, tangent, [growth * (tuft ? 17 : 21), growth * 8], bow, skin);
      });
    }
  }
}

/** @param d - Common body and head draft, with any visible claws declared
 * directly at the corresponding digit tips. @param p - Resolved anatomy
 * and dress. @param t - Independent normalized responses. Append additional
 * surfaces and any tail joints before the caller seals the inventory.
 * @param registration - Alternate skin registration. Default chart is unchanged. */
export function speciesBody(d: Draft, p: Human, t: Traits, registration?: BodyRegistration): void {
  const r = frame(p, d.legacyRig);
  // Half an editor step prevents tiny residual blend weights declaring
  // unresolvable anatomy. A smaller tail cannot carry a separate fin.
  if (t.tail >= 0.005) tail(d, r, t, registration?.sacrum);
  if (t.dorsal >= 0.005) dorsal(d, r, t.dorsal, registration);
  for (const s of [1, -1] as const) {
    if (sleeveCut(p) !== "long") fringe(d, r, t, s, true, registration);
    if (bottomCut(p) !== "long") fringe(d, r, t, s, false, registration);
  }
}
