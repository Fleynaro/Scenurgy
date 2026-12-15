import type { V } from "../mesh";
import { along, mix, smooth } from "../body/frame";
import { defaults, type Human } from "../parameters";
import { traitsOf, type Traits } from "../../species/traits";
import type { Binding } from "./atlas";

/** Millimetres throughout registration. Only the final position and sparse
 * expression vectors enter the SDK's metre coordinate system. */
export class Sculpt {
  readonly traits: Traits | undefined;
  readonly reach: number;
  readonly scale: number;
  readonly headScale: number;
  readonly w: number;
  // Paired centres of the Studio rings, NOT endpoints of an analytical
  // cylinder. The native bones follow the two different A stances.
  readonly shoulder: V;
  readonly elbow: V;
  readonly wrist: V;
  readonly hip: V;
  readonly knee: V;
  readonly ankle: V;

  /** @param p - Human's admitted proportion and pigment controls. */
  constructor(readonly p: Human) {
    this.traits = traitsOf(p);
    this.reach = 0.2 * (p.armLength - 0.5) + 0.115 * (this.traits?.longArms ?? 0);
    this.scale = p.height / 1760;
    this.headScale = 1 + 0.164 * (p.headSize - 0.5);
    this.w = p.femininity;
    this.shoulder = along([190, 1380, -6], [165, 1390, -10], this.w);
    this.elbow = along([306, 1141, 0], [255, 1140, -30], this.w);
    this.wrist = along([392, 924, 66], [368, 927, 27], this.w);
    this.hip = along([95, 916, 6], [98, 928, 3], this.w);
    this.knee = along([145, 472, -18], [117, 484, -7], this.w);
    this.ankle = along([179, 72, -61], [129, 80, -46], this.w);
  }

  /** @param x - Lateral coordinate (mm). @param y - Vertical station.
   * @param z - Depth (mm). @returns Asset metres in a right-handed frame. */
  metres(x: number, y: number, z: number): V {
    return [x * this.scale, y * this.scale, z * this.scale];
  }

  /** Scale around crown and the local head centre rather than a distant
   * world origin. The neck blends the same adjustment used for its joints.
   * @param v - Source point in millimetres. @param weight - Attachment.
   * @returns Deformed point in metres. */
  head([x, y, z]: V, weight = 1): V {
    const s = (this.headScale - 1) * weight;
    // Share one cranial warp between scalp, eyes, ears and hair. The
    // lower face and gaze centre are outside of the vault falloff.
    const vault = (this.traits?.cranium ?? 0) * smooth(1659, 1760, y) * weight;
    const lift = (this.traits?.longNeck ?? 0) * smooth(1456, 1530, y) * weight;
    return this.metres(
      x * (1 + s + 0.22 * vault + (this.p.faceWidth - 0.5) * 0.22 * weight),
      y + (y - 1760) * s + 29 * vault + 31 * lift,
      z + (z - 48) * (s + 0.22 * vault + (this.p.faceDepth - 0.5) * 0.2 * weight),
    );
  }

  /** @param v - Vertex identity and sparse edit zones.
   * @returns The unposed correspondence. Control deltas vanish at neutral. */
  reference(v: Binding) {
    return along(v.male, v.female, this.w);
  }

  /** @param v - Immutable reference-space metadata.
   * @returns One unique adjusted position; incident triangles must reuse it. */
  position(v: Binding): V {
    const pos = this.reference(v),
      { p } = this;
    const [x, y, z] = pos,
      u = Math.abs(x),
      s = v.side;
    const mask = (id: string) => v.zones[id] ?? 0;
    if (y > 1455 && mask("head") > 0) {
      const mouth = mask("mouth"),
        chin = mask("chin"),
        cheek = mask("cheek"),
        tip = mask("nose"),
        orbit = mask("orbit"),
        ear = mask("ear"),
        // Blend the upper ear as one rim. Keep the existing fan and
        // elf responses when no cat lift is requested.
        cat = this.traits?.catEars ?? 0,
        sum = Math.max(
          1,
          cat + Math.min(1, (this.traits?.pointedEars ?? 0) + (this.traits?.finEars ?? 0)),
        ),
        lift = (cat * mask("earApex")) / sum,
        feline = this.traits?.feline ?? 0,
        reptile = this.traits?.reptile ?? 0,
        pad = feline * mask("whiskerPad"),
        nose = feline * tip,
        plane = reptile * mask("snoutPlane"),
        sweep = ((this.traits?.pointedEars ?? 0) * mask("helix")) / sum,
        fan = ((this.traits?.finEars ?? 0) * mask("auricle")) / sum,
        expansion = (this.traits?.largeEyes ?? 0) * mask("orbit"),
        snout = (this.traits?.muzzle ?? 0) * mask("muzzle"),
        ridge = (this.traits?.brow ?? 0) * mask("brow");
      const dx =
        s * 15 * lift +
        x * (0.17 * nose + 0.13 * plane + 0.05 * pad) +
        s * (46 * sweep + 28 * fan + (u - 33) * 0.34 * expansion) +
        x * snout * 0.085 +
        x * (p.jawWidth - 0.5) * 0.3 * mask("jaw") +
        x * (p.chinWidth - 0.5) * 0.35 * chin +
        s * cheek * (10 * (p.cheekbones - 0.5) + 9 * (p.cheeks - 0.5)) +
        s * tip * (u * 0.45 * (p.noseWidth - 0.5) + 1.6 * p.asymmetry * s) +
        s * orbit * (6 * (p.eyeSpacing - 0.5) + (u - 33) * 0.25 * (p.eyeSize - 0.5)) +
        s * ear * (12 * (p.earAngle - 0.5) + (u - 70) * 0.32 * (p.earSize - 0.5)) +
        x * mouth * 0.31 * (p.mouthWidth - 0.5);
      const dy =
        124 * lift +
        3 * nose +
        2 * plane +
        47 * sweep +
        (y - 1613) * 0.42 * fan +
        (y - 1644 - this.w) * 0.48 * expansion -
        2.4 * ridge -
        chin * 13 * (p.chinLength - 0.5) -
        tip * 10 * (p.noseLength - 0.5) +
        orbit *
          ((u - 33) * 0.26 * (p.eyeTilt - 0.5) +
            (y - (1644 + this.w)) * 0.46 * (p.eyeOpening - 0.5)) +
        mouth *
          (7 * (p.mouthHeight - 0.5) +
            s * 0.04 * u * p.asymmetry +
            (y - 1572) * 0.3 * (p.lipVolume - 0.5)) +
        ear * (y - 1622) * 0.35 * (p.earSize - 0.5) +
        mask("brow") * 5 * (p.browHeight - 0.5);
      const dz =
        -8 * lift -
        4 * nose +
        8 * pad +
        11 * plane -
        6 * tip * reptile -
        20 * sweep -
        16 * fan +
        33 * snout +
        10 * ridge +
        chin * (p.chinProjection - 0.5) * 15 +
        cheek *
          (11 * (p.cheeks - 0.5) +
            6 * (p.cheekbones - 0.5) -
            3 * (p.maturity - defaults.maturity) +
            s * 1.5 * p.asymmetry) +
        (p.noseTip - 0.5) * 13 * tip +
        (p.noseBridge - 0.5) * 10 * mask("bridge") +
        mouth * (p.lipVolume - 0.5) * 6 +
        ear * ((z - 42) * 0.28 * (p.earSize - 0.5) - 7 * (p.earAngle - 0.5)) +
        orbit * smooth(1644, 1654, y) * (p.lidFold - defaults.lidFold) * 2;
      return this.head([x + dx + s * mask("shoulder") * this.span(), y + dy, z + dz], mask("head"));
    }
    const fat = p.fat - defaults.fat,
      muscle = p.muscle - defaults.muscle;
    // The two source bodies already have well-defined shoulders and limbs.
    // The shorter travel below neutral must *remove* that definition; 0.0
    // cannot be a scaled copy of a broad athletic frame.
    const tone = muscle < 0 ? 1.55 * muscle : muscle;
    const soft = fat < 0 ? 1.18 * fat : fat;
    // Partition the trunk by height instead of adding the hip and waist
    // masks. They overlap almost completely at the belt. The same field
    // must continue through the top of the thighs, even on shared seams.
    const aboveHip = smooth(855, 1060 + 42 * this.w, y);
    const pelvis = smooth(475, 810, y) * (1 - aboveHip) * smooth(260, 202, u);
    const trunk = smooth(0, 0.45, mask("abdomen") + mask("hip") + mask("chest"));
    const waist = aboveHip * smooth(1260, 1105, y) * trunk;
    const chest = mask("chest");
    const shoulder = mask("shoulder") + mask("arm") * (1 - mask("shoulder"));
    // The male base contains two fully sculpted pectorals. Scaling depth
    // alone retains the groove and the highlight even at zero muscle. Blend
    // the front plate towards a continuous convex rib cage, stopping before
    // the axilla and clavicle. Do this in rest space *before* sizing the chest.
    const relaxed = smooth(defaults.muscle, 0.045, p.muscle);
    const relief =
      0.78 *
      (1 - this.w) *
      relaxed *
      smooth(1140, 1220, y) *
      smooth(1420, 1310, y) *
      smooth(25, 105, z) *
      smooth(178, 139, u);
    const sternum = 137 - 0.00175 * x * x - 0.0014 * (y - 1215) ** 2;
    const shell = mix(z, sternum, relief);
    // Feather the outer deltoid into the upper arm as tone recedes. The
    // shoulder pivot and bone length remain independent of tissue thickness.
    const deltoid = relaxed * smooth(126, 244, u) * smooth(1185, 1340, y) * smooth(1485, 1400, y);
    const dx =
      x *
        (pelvis * (0.24 * soft + 0.18 * (p.hipWidth - 0.5)) +
          waist * (0.43 * soft + 0.2 * (p.waistWidth - 0.5)) +
          chest *
            smooth(187, 126, u) *
            (0.15 * soft + 0.145 * tone + 0.075 * (p.chestSize - 0.5))) +
      s * (shoulder * this.span() - 9 * deltoid * (1 - 0.75 * this.w));
    // Fat is not a second muscle slider. Give the abdomen more projection
    // towards the front than the back; keep the thorax and pelvis shallower.
    const front = smooth(-22, 135, shell);
    const dz =
      shell -
      z +
      (shell - 18) *
        (pelvis * soft * 0.28 +
          waist * soft * 0.39 +
          chest * (0.21 * soft + 0.13 * tone + 0.23 * (p.chestSize - 0.5) * front)) +
      80 * front * Math.max(0, fat) * aboveHip * smooth(1290, 1035, y) * trunk;
    const dy = this.length(y);
    if (mask("arm") || mask("hand")) {
      const centre = this.axis(y, this.shoulder, this.elbow, this.wrist);
      // Preserve the small shared axillary fold while changing the outside
      // silhouette of the deltoid and both sides of the upper arm.
      const arm = 0.25 * soft + 0.315 * tone + 0.26 * (p.armSize - 0.5);
      // Three independently minimal girths can otherwise invert a narrow
      // upper-arm triangle after decimation. Keep a soft, monotone limit.
      const radius = arm >= -0.285 ? arm : -0.285 + 0.013 * Math.expm1((arm + 0.285) / 0.013);
      const thickness = radius * (mask("biceps") * smooth(161, 225, u) + 0.73 * mask("forearm"));
      const stretch = this.reach * mask("arm");
      const size = 0.26 * (p.handSize - 0.5) * mask("hand");
      const delta = (i: 0 | 1 | 2, value: number) =>
        (value - centre[i]) * thickness +
        (Math.max(0, 1 - mask("hand")) * (value - this.wrist[i]) +
          this.wrist[i] -
          this.shoulder[i]) *
          stretch +
        (value - this.wrist[i]) * size;
      return this.metres(
        x + dx + s * delta(0, u),
        y + mix(dy, this.length(this.shoulder[1]), mask("arm")) + delta(1, y),
        z + dz + delta(2, z),
      );
    }
    if (mask("thigh") || mask("calf") || mask("foot")) {
      const centre = this.axis(y, this.hip, this.knee, this.ankle);
      const girth =
        mask("thigh") * (1 - pelvis) * (0.29 * soft + 0.2 * tone + 0.25 * (p.thighSize - 0.5)) +
        mask("calf") * (0.19 * soft + 0.2 * tone + 0.29 * (p.calfSize - 0.5));
      // The inside of each thigh runs into the symmetry plane. Never
      // translate a shared centre-line point past the opposite leg.
      const lateral = (u - centre[0]) * girth * smooth(0, 91, u);
      const size = mask("foot") * 0.24 * (p.footSize - 0.5);
      return this.metres(
        x + dx + s * (lateral + (u - this.ankle[0]) * size),
        y + dy + y * size,
        z + dz + (z - centre[2]) * girth + (z - this.ankle[2]) * size,
      );
    }
    return this.metres(x + dx, y + dy, z + dz);
  }

  /** @returns Half-span adjustment for the shoulder, elbow, wrist and digits. */
  span() {
    return (
      17 * (this.traits?.broadFrame ?? 0) +
      38 * (this.p.shoulderWidth - 0.5) +
      18 * (this.p.fat - defaults.fat) +
      14 * (this.p.muscle - defaults.muscle) +
      19 * Math.min(0, this.p.muscle - defaults.muscle)
    );
  }
  /** @param y - Source ordinate. @returns Leg length taken out of the trunk, not the head. */
  length(y: number) {
    return 110 * (this.p.legLength - 0.5) * smooth(40, 879, y) * smooth(1430, 900, y);
  }

  /** @param y - Segment station. @param a - Root. @param b - Bend.
   * @param c - Tip. @returns Local edit centre; does not replace source outline. */
  private axis(y: number, a: V, b: V, c: V) {
    return y < b[1]
      ? along(b, c, (b[1] - y) / (b[1] - c[1]))
      : along(a, b, (a[1] - y) / (a[1] - b[1]));
  }
}
