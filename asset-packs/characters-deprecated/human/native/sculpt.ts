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
  /** [0, 1] tone lost below the Studio stock. */
  private readonly relaxed: number;
  /** [0, 1] slim tissue envelope, reduced by either padding or training. */
  private readonly slender: number;
  /** [0, 1] extra soft tissue, independent of underlying muscle. */
  private readonly padding: number;
  /** [0, 1] trained volume above the stock muscle setting. */
  private readonly trained: number;
  /** Blends small relief only, not body girth or frame proportions. */
  private readonly softened: number;
  /** Fractional neck expansion; zero on both unedited Studio bases. */
  private readonly collar: number;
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
    // Art direction, not a sex or build classifier. Cache the nonlinear
    // responses once per recipe; the controls still mix continuously.
    this.relaxed = smooth(defaults.muscle, 0.045, p.muscle);
    this.padding = smooth(defaults.fat, 1, p.fat);
    this.trained = smooth(defaults.muscle, 1, p.muscle);
    this.slender =
      this.relaxed * (1 - this.padding) * (0.52 + 0.48 * smooth(defaults.fat, 0, p.fat));
    // A low-tone collar loses up to a fifth of its width. Padding fills
    // more than training but both can coexist; taper their combined gain
    // to keep clearance within the structured collar's outer ring.
    this.collar =
      -0.186 * this.slender +
      0.182 * this.padding +
      0.084 * this.trained * (1 - 0.64 * this.padding);
    // A weakly trained shoulder reads softer without extra fat; a padded
    // shoulder can still sit over a strongly developed arm. Neutral and
    // lean trained stock have zero additional softening.
    this.softened =
      1 - (1 - 0.9 * this.relaxed) * (1 - 0.74 * this.padding * (1 - 0.42 * this.trained));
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
    // The collar straddles two registration paths: cervical vertices
    // follow the head, the clavicles follow the thorax. Sample ONE field
    // on the original cage, not a head-only scale or a change of pose.
    // Its footprint narrows below the jaw; the throat sits about 24 mm
    // forward of the origin. Leave the chin, mouth and hairline untouched.
    // The lower jaw overlaps the neck in height. Its nearest edge is
    // at z = 48 mm: move the forward cutoff back as we approach it.
    const neck =
      this.collar !== 0 && y > 1400 && y < 1548
        ? this.collar *
          smooth(1400, 1495, y) *
          smooth(1548, 1514, y) *
          smooth(151, 65, u) *
          smooth(66 - 18 * smooth(1482, 1514, y), 23, z)
        : 0;
    const lateralNeck = x * neck;
    const depthNeck = (z - 24) * 0.68 * neck;
    // Hollow the inner shoulder slope on slight builds, not the joint.
    // The first 65–100 mm from the midline carry the trapezius; taper
    // out at the acromion and across the nape. The female reference is
    // already flatter and needs less vertical travel. A trained shoulder
    // lifts its cap, while padding simply rounds the neckline.
    // Local rounding of the transition on the padded shoulder, behind
    // the neckline as well as in front. The previous collar warp owns
    // the neck circumference; this is a shallow (at most 9 mm) relief
    // adjustment, ending just below the measured neck ring at y=1510.
    // Lower the inner ridge and slightly lift the far end; a single
    // whole-shoulder tilt would also move the arm socket and the collar.
    const upperCrest =
      this.padding > 0 && y > 1370 && y < 1510 && u < 170
        ? this.softened *
          this.padding *
          smooth(1370, 1458, y) *
          smooth(1510, 1477, y) *
          smooth(106, 65, Math.abs(z - 7)) *
          (-9 * smooth(42, 84, u) * smooth(164, 103, u) +
            2.5 * smooth(135, 155, u) * smooth(170, 152, u))
        : 0;
    const crest =
      upperCrest +
      (y > 1350 && y < 1515 && u < 245
        ? smooth(1350, 1460, y) *
          smooth(1515, 1498, y) *
          smooth(17, 70, u) *
          smooth(73, 38, Math.abs(z)) *
          (smooth(178, 92, u) *
            (2 * this.trained + this.padding - (20 - 10 * this.w) * this.slender) +
            smooth(125, 176, u) * smooth(245, 191, u) * (5 * this.trained + 4 * this.slender))
        : 0);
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
      return this.head(
        [
          x + dx + s * mask("shoulder") * this.span() + lateralNeck,
          y + dy + crest,
          z + dz + depthNeck,
        ],
        mask("head"),
      );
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
    // A padded upper body can still have strong arms and a developed
    // chest without showing a hard groove. Blend only relief, not volume.
    const { relaxed, padding, slender, trained } = this;
    const relief =
      mix(0.78 * relaxed + 0.17 * trained, 0.69 + 0.14 * relaxed, padding) *
      (1 - this.w) *
      smooth(1140, 1220, y) *
      smooth(1420, 1310, y) *
      smooth(25, 105, z) *
      smooth(178, 139, u);
    const sternum = 137 - 0.00175 * x * x - 0.0014 * (y - 1215) ** 2;
    // Cover soft chests rather than shrinking them into the ribs.
    // Leave the underlying female bust intact. On lean trained figures
    // increase projection over each muscle, not across the sternum.
    // Keep the raised volume broad (centre x=73, y=1270) and at most
    // 3 mm high to avoid a hard lower ledge. Skip inactive patches:
    // most of the vertices are nowhere near a chest, nape or hip.
    const volume =
      trained > 0 && y > 1135 && z > 78
        ? 3 *
          trained *
          (1 - padding) *
          (1 - this.w) *
          smooth(78, 125, z) *
          smooth(113, 34, Math.abs(u - 73)) *
          smooth(135, 32, Math.abs(y - 1270)) *
          smooth(0, 48, u)
        : 0;
    const shell = mix(z, sternum + 12 * padding, relief) + volume;
    // Feather the outer deltoid into the upper arm as tone recedes. The
    // shoulder pivot and bone length remain independent of tissue thickness.
    const deltoid = relaxed * smooth(126, 244, u) * smooth(1185, 1340, y) * smooth(1485, 1400, y);
    // The original male seat narrows at 905 mm then flares again at
    // the upper thigh. The pelvis scale amplified this into a visible
    // notch below a large abdomen. Redistribute that volume vertically,
    // tapering towards the softer, already continuous female curve.
    // Fade out behind the flank before reaching the gluteal fold: the
    // narrow Mid triangles immediately under the seat cannot take
    // opposite lateral edits on their upper and lower corners.
    const flank =
      padding > 0 && pelvis > 0
        ? padding *
          (1 - this.w) *
          pelvis *
          smooth(-48, 0, z) *
          (0.066 * smooth(817, 909, y) * smooth(1010, 919, y) -
            0.05 * smooth(612, 767, y) * smooth(893, 792, y))
        : 0;
    // Transfer a little of the lateral ridge directly below the armpit
    // down the rib arc. On very slender figures the outer latissimus
    // forms a second taper below the armhole; recess that side arc
    // across its full height (1160–1365 mm), without hollowing the
    // chest plate or pulling the inside of the separate upper arm.
    // The additional edit follows slenderness, not lack of tone alone:
    // a broad, softly padded figure should not acquire a pinched waist.
    const lateralRibs =
      this.softened > 0 && y > 1108 && y < 1365
        ? smooth(105 - 16 * this.w, 151 - 21 * this.w, u) *
          smooth(215 - 25 * this.w, 178 - 24 * this.w, u) *
          smooth(104, 60, z) *
          (2.7 * this.softened * smooth(1108, 1165, y) * smooth(1235, 1165, y) -
            (4 * this.softened +
              11.5 * slender * (1 - 0.26 * this.w) * smooth(0.4, 0.17, mask("arm"))) *
              smooth(1162, 1254, y) *
              smooth(1365, 1271, y))
        : 0;
    // A tiny soft-tissue adjustment, not a change of shoulder span:
    // move both surfaces of the outer shoulder together at the cap,
    // then return to the original forearm, hand and clavicle centres.
    const leanShoulder =
      slender > 0 && y > 1240 && y < 1480
        ? 4.6 *
          slender *
          smooth(1240, 1378, y) *
          smooth(1480, 1420, y) *
          smooth(145 - 19 * this.w, 199 - 25 * this.w, u)
        : 0;
    const dx =
      lateralNeck +
      s * (lateralRibs - leanShoulder) +
      x *
        (flank +
          pelvis * (0.24 * soft + 0.18 * (p.hipWidth - 0.5)) +
          waist * (0.43 * soft + 0.2 * (p.waistWidth - 0.5)) +
          chest *
            smooth(187, 126, u) *
            (0.15 * soft +
              0.145 * tone +
              0.075 * (p.chestSize - 0.5) -
              0.046 * slender * (1 - this.w) * smooth(1160, 1260, y))) +
      s * (shoulder * this.span() - 9 * deltoid * (1 - 0.75 * this.w));
    // Fat is not a second muscle slider. Give the abdomen more projection
    // towards the front than the back; keep the thorax and pelvis shallower.
    const front = smooth(-22, 135, shell);
    // Give extra soft tissue a lower centre, keeping its projection
    // broad and rounded across the belt rather than adding a hard shelf.
    const belly =
      padding > 0 && trunk > 0
        ? padding *
          (10 * smooth(744, 990, y) * smooth(1140, 972, y) -
            7 * smooth(1050, 1160, y) * smooth(1265, 1180, y))
        : 0;
    // Flatten small scapular peaks towards a broad curved dorsal plate.
    // Its depth and width interpolate the two Studio reference frames.
    // Near the spine and shoulder joint fade to zero, leaving the normal
    // shoulder-blade silhouette and spine valley, not a flat slab.
    const backPlate =
      this.softened > 0 && z < -40 && y > 1160 && y < 1478 && u < 209
        ? 0.21 *
          this.softened *
          smooth(1160, 1290, y) *
          smooth(1478, 1372, y) *
          smooth(-40, -76, z) *
          smooth(24, 65, u) *
          smooth(209, 158, u) *
          (mix(-102, -80, this.w) + (u * u) / mix(2960, 2640, this.w) - z)
        : 0;
    const dz =
      depthNeck +
      backPlate +
      shell -
      z +
      (shell - 18) *
        (pelvis * soft * 0.28 +
          waist * soft * 0.39 +
          chest * (0.21 * soft + 0.13 * tone + 0.23 * (p.chestSize - 0.5) * front)) +
      front * trunk * (80 * Math.max(0, fat) * aboveHip * smooth(1290, 1035, y) + belly);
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
      // A padded or slender arm does not show an abrupt shelf below
      // the deltoid. Shift only the radial profile above the elbow.
      // The outside of the cap is lowered; a little depth bridges its
      // lower groove, front AND back. At most 5 mm at the cap, 3 mm at
      // the groove. The inner fold receives neither lateral displacement
      // nor an arm/torso welding tolerance. Keep the original joint axis.
      const side = u - centre[0];
      const depth = z - centre[2];
      // The Studio ownership crosses the armhole along a shared edge.
      // Fade with its existing continuous weight before reaching it.
      const armAllowance = this.softened * smooth(0, 0.14, mask("arm"));
      const cap =
        armAllowance > 0 && y > 1270 && y < 1470
          ? armAllowance *
            smooth(1270, 1383 - 8 * this.w, y) *
            smooth(1470, 1393, y) *
            smooth(9, 45, side)
          : 0;
      // Fill the shallow outer transition between the cap and the
      // middle of the arm. Globe-wide shrink would keep its profile
      // kink and sacrifice upper-arm volume. Four millimetres is the
      // difference measured between adjacent Studio sections here.
      const outerTransition =
        armAllowance > 0 && y > 1234 && y < 1387
          ? 4.6 *
            armAllowance *
            smooth(1234, 1315, y) *
            smooth(1387, 1315, y) *
            smooth(12, 45, side)
          : 0;
      const sleeve =
        armAllowance > 0 && y > 1180 && y < 1470
          ? armAllowance *
            smooth(155 - 20 * this.w, 207 - 24 * this.w, u) *
            smooth(8, 61 - 12 * this.w, Math.abs(depth)) *
            Math.sign(depth) *
            (2.9 * smooth(1180, 1305, y) * smooth(1378, 1305, y) -
              5 * smooth(1270, 1394, y) * smooth(1470, 1394, y))
          : 0;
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
        x + dx + s * (delta(0, u) - 3.5 * cap + outerTransition),
        y + mix(dy, this.length(this.shoulder[1]), mask("arm")) + delta(1, y) + crest,
        z + dz + delta(2, z) + sleeve,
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
    return this.metres(x + dx, y + dy + crest, z + dz);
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
