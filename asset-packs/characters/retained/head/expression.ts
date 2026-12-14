import type { Mesh, V } from "../../human/mesh";
import { type Face, type Side, bell, mix, ramp } from "./frame";

/** Per-vertex anatomical annotations on the neutral sculpt. They follow the
 * patch parameterization, so widths and sampling density cannot exchange
 * upper/lower or left/right assignments.
 */
export interface Muscle {
  /** Lower-to-upper coordinate of the exposed white. */ readonly white?: number;
  /** +1 upper lip, -1 lower lip. */ readonly lip?: Side;
  /** Strength at the lip seam. Fades to zero into the cheeks. */ readonly seal?: number;
  /** +1 upper eyelid, -1 lower eyelid. */ readonly lid?: Side;
  /** Normalized distance from the medial to lateral corner, -1 to +1. */ readonly orbit?: number;
  /** Lid weight, one on the wet line and zero at the orbital rim. */ readonly lidWeight?: number;
  /** True for the entire ocular surface, including the sclera. */ readonly globe?: boolean;
  /** Moving gaze features, expressed in the local eye tangent plane. */ readonly gaze?: boolean;
  /** One on the lower teeth, zero on the upper, interpolated in the throat. */ readonly jaw?: number;
  /** Tongue protrusion, full at the rounded tip. */ readonly tongue?: number;
}

/**
 * @param f - Common portrait landmarks and scale.
 * @param at - Neutral point in sculpt millimetres.
 * @param u - Signed normalized face abscissa, or a temple for rear vertices.
 * @param muscle - Patch-specific weights, absent on ordinary skin.
 * @returns Sparse ARKit displacement dictionary measured in asset metres.
 * Traversing the sculpt once is enough. Never allocate a complete mesh per
 * expression or mutate the caller's neutral vertex.
 */
export function expressions(f: Face, at: V, u: number, muscle: Muscle = {}): Record<string, V> {
  const [x, y, z] = at,
    dx = Math.abs(u),
    dir = u < 0 ? -1 : 1,
    side = u < 0 ? "Right" : "Left";
  const targets: Record<string, V> = {};
  /** @param key - Channel label. @param a - Horizontal travel.
   * @param b - Vertical travel. @param c - Forward travel, all in local mm.
   * Values below 0.01 mm fall below the intended silhouette resolution.
   */
  function move(key: string, a: number, b: number, c: number): void {
    if (Math.abs(a) + Math.abs(b) + Math.abs(c) > 0.01) targets[key] = f.delta([a, b, c]);
  }
  if (muscle.globe) {
    if (muscle.gaze) {
      // Independent excursions along a tangent to the exposed eye. A small
      // projection correction keeps the iris in front of the curved sclera.
      // Finite differences of the same paraboloid as cornea(). Include
      // the linear slope of the underlying face as well as the curvature.
      const slope = 0.42 + (dx - f.eye) / 24;
      const shift = (4.6 * f.ring(110)[1]) / 70;
      move("eyeLookIn" + side, -dir * shift, 0, 4.6 * slope - 4.6 ** 2 / 48);
      move("eyeLookOut" + side, dir * shift, 0, -4.6 * slope - 4.6 ** 2 / 48);
      move("eyeLookUp" + side, 0, 3.5, (110 - y) * 0.175 - 3.5 ** 2 / 40);
      move("eyeLookDown" + side, 0, -3.5, (y - 110) * 0.175 - 3.5 ** 2 / 40);
    } else if (muscle.white !== undefined) {
      const shift = mix(-1.6, 3.3, muscle.white) * (1 - (muscle.orbit ?? 0) ** 2);
      move("eyeWide" + side, 0, shift, ((y - 110) ** 2 - (y + shift - 110) ** 2) / 40);
    }
    return targets;
  }
  // The jaw hinge sits near the ear. A 13 degree rotation about +X in our
  // +Z-facing convention lowers and retracts the chin. The maxilla is fixed.
  const vertical = y - f.mouth;
  const anterior = ramp((z + 20) / 62);
  const jaw = muscle.jaw ?? ramp((10 - vertical) / 28) * anterior;
  const seal = muscle.seal ?? 0;
  const influence =
    muscle.lip === undefined
      ? jaw
      : mix(jaw, 0.5 - 0.5 * muscle.lip * ramp((1.02 - dx / f.lips) * 1.75), seal);
  if (influence > 0 || seal > 0) {
    const angle = 0.226,
      rise = y - 96,
      reach = z + 12;
    const drop = (Math.cos(angle) - 1) * rise - Math.sin(angle) * reach;
    const pull = Math.sin(angle) * rise + (Math.cos(angle) - 1) * reach;
    move("jawOpen", 0, drop * influence, pull * influence);
    move("jawForward", 0, -influence, 8 * influence);
    move("jawLeft", 8 * influence, 0, 0);
    move("jawRight", -8 * influence, 0, 0);
    // This product coefficient cancels the opening on the lip seam only.
    // A closed mouth can therefore coexist with lowered teeth. The regular
    // mouthClose below is also independently useful in the neutral pose.
    if (seal > 0) move("jawOpen_mouthClose", 0, -drop * influence * seal, -pull * influence * seal);
  }
  if (muscle.jaw !== undefined) {
    const t = muscle.tongue ?? 0;
    // Lift the body over the lower incisors before draping the free tip
    // across the lip. Forward travel alone barely changes a frontal view.
    // The anterior 42% bends through 17 mm while the root stays anchored.
    move("tongueOut", 0, 5 * t - 17 * ramp((t - 0.58) / 0.42), 34 * t);
    return targets;
  }
  const cheek = bell(dx - 40, 19) * bell(y - 79, 20) * anterior;
  move("cheekPuff", dir * 6 * cheek, 0, 11 * cheek);
  move("cheekSquint" + side, 0, 5 * cheek, 2 * cheek);
  const wrinkle = bell(dx - 11 * f.nose, 11) * bell(y - f.tip - 3, 14) * ramp(dx / 9) * anterior;
  move("noseSneer" + side, dir * 1.7 * wrinkle, 6 * wrinkle, 1.5 * wrinkle);
  // Brow fields share the same arch as the visible eyebrow fibres.
  const brow = bell(y - f.brow, 11) * anterior;
  const inner = brow * bell(dx - 13, 15),
    outer = brow * bell(dx - 43, 16);
  move("browInnerUp", 0, 8 * inner, 0.75 * inner);
  move("browOuterUp" + side, 0, 8 * outer, 0.75 * outer);
  move(
    "browDown" + side,
    -dir * 2 * inner * ramp(dx / 8),
    -6 * (inner + 0.6 * outer) * ramp(dx / 9),
    inner,
  );
  if (muscle.lid !== undefined) {
    const lid = muscle.lid,
      t = muscle.orbit ?? 0,
      w = muscle.lidWeight ?? 0;
    const closure = 110 + t * (0.5 + 3 * (f.p.eyeTilt - 0.5)) - 1.25 * (1 - t * t) - y;
    // The final wet lines coincide on a slightly downward arc. Pass over
    // the corneal cap during interpolation, without moving the eyeball.
    move(
      "eyeBlink" + side,
      0,
      w * closure,
      ((y - 110) ** 2 - (y + closure * w - 110) ** 2) / 40 + 0.56 * w,
    );
    move("eyeSquint" + side, 0, closure * w * (lid === 1 ? 0.36 : 0.86), 0.54 * w);
    move("eyeWide" + side, 0, lid * w * (lid === 1 ? 3.3 : 1.6) * (1 - t * t), -0.08 * w);
  }
  if (y > f.mouth + 42 || anterior === 0) return targets;
  const t = dx / f.lips;
  const focus = bell(vertical, 15) * bell(t, 1.08) * anterior;
  const mouth = Math.max(seal, focus);
  const corner = bell(t - 1, 0.48) * bell(vertical, 13) * anterior;
  const flank = ramp(dx / 14);
  const cupid = bell(t, 0.84) * mouth;
  const line = muscle.lip ?? (vertical >= 0 ? 1 : -1);
  // Across the opening both edges meet at t=1. Opposed motions die away
  // there, while the shared corner fields remain at maximum leverage.
  const parting = (1 - ramp((t - 0.58) / 0.42)) * mouth;
  const upper = line === 1 ? parting : 0,
    lower = line === -1 ? parting : 0;
  move("mouthClose", 0, -line * 0.48 * seal * (1 - Math.min(1, t * t)), 0.4 * seal);
  move("mouthLeft", 9 * mouth, 0, 0);
  move("mouthRight", -9 * mouth, 0, 0);
  move("mouthPucker", -x * 0.32 * mouth, 0, 10 * mouth);
  move("mouthFunnel", -x * 0.21 * mouth, line * 4.8 * parting, 6 * mouth);
  move("mouthRollUpper", 0, -2.3 * upper, -4.5 * upper);
  move("mouthRollLower", 0, 2.5 * lower, -4.5 * lower);
  move("mouthShrugUpper", 0, 4.8 * upper, 2.8 * upper);
  move("mouthShrugLower", 0, 4.6 * lower, 2.1 * lower);
  move(
    "mouthSmile" + side,
    dir * 5.8 * corner,
    8.5 * corner + 1.4 * cheek + 4.7 * upper * (0.5 + 0.5 * flank),
    -2.6 * corner,
  );
  // Both sides share the centre of the Cupid’s bow. Cross-fading here
  // avoids a centreline discontinuity during an asymmetric smile.
  move(dir === 1 ? "mouthSmileRight" : "mouthSmileLeft", 0, 2.35 * upper * (1 - flank), 0);
  move("mouthFrown" + side, dir * 1.6 * corner, -8 * corner, 0.45 * corner);
  move("mouthDimple" + side, dir * 2.4 * corner, 2 * corner, -5.5 * corner);
  move("mouthStretch" + side, dir * 10 * corner, -1.6 * corner, -1.3 * corner);
  move(
    "mouthPress" + side,
    -dir * 1.3 * mouth * flank,
    -line * 1.4 * mouth * flank,
    -2.6 * mouth * flank,
  );
  move(
    "mouthLowerDown" + side,
    dir * 1.8 * lower * flank,
    -8 * lower * flank,
    -cupid * lower * flank,
  );
  move("mouthUpperUp" + side, dir * upper * flank, 7 * upper * flank, cupid * upper * flank);
  return targets;
}

/**
 * @param m - Current output batch.
 * @param f - Same landmark map used to construct the surface.
 * @param at - Local neutral point in sculpt millimetres.
 * @param u - Signed chart coordinate.
 * @param muscle - Optional lip, eye or oral cavity annotation.
 * @param tint - Local linear multiplier for the selected material.
 * @returns Index of a vertex driven by the head bone and sparse facial shapes.
 */
export function point(
  m: Mesh,
  f: Face,
  at: V,
  u: number,
  muscle: Muscle = {},
  tint: V = [1, 1, 1],
): number {
  return m.vertex(f.pos(at), "head", expressions(f, at, u, muscle), tint);
}
