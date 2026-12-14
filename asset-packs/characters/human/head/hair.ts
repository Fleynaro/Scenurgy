import type { Draft, Mesh, V } from "../mesh";
import { bangs, braid, fibre } from "./locks";
import { headwear, seat } from "./headwear";
import { type Face, type Level, type Side, bell, mix, ramp } from "./frame";

/** One turn in radians. All angular charts start at the centre of the forehead. */
const turn = 2 * Math.PI;

/**
 * @param angle - Signed angle around the head in radians.
 * @param receding - Keep the sides and back but expose the upper forehead.
 * @param part - Parting position; 0.5 is centred.
 * @returns Hairline elevation. A frontal peak, recessed temples, sideburns,
 * ear cutouts and the nape form one periodic function without cut seams.
 */
function hairline(angle: number, receding: boolean, part: number): number {
  const a = Math.acos(Math.cos(angle));
  // Recede more at each temple than at the centre. Blend back into
  // the standard sideburn before the ear. Both caps and locks sample
  // this root curve, so a higher forehead never lifts the entire cut.
  // The central peak sits six sculpt mm higher. A further twelve
  // taper in across the temple arc (about 40 degrees to either side)
  // and fade to zero by the 69-degree sideburn. Use the shortest arc
  // so the azimuth seam is continuous on close and distant models.
  // A side part exposes more of that temple; the fuller opposite side
  // covers the same amount. Bound this small imbalance to three mm and
  // use the signed sine so there is no jump across the central peak.
  const retreat = receding
    ? (6 + (12 + 6 * (part - 0.5) * Math.sin(angle)) * bell(a - 0.69, 0.33)) *
      ramp((1.2 - a) / 0.48)
    : 0;
  return (
    182 +
    retreat -
    4 * bell(a, 0.22) -
    3 * bell(a - 0.8, 0.17) -
    49 * ramp((a - 0.68) / 0.62) -
    23 * bell(a - 1.26, 0.15) -
    65 * ramp((a - 1.64) / 0.55) +
    1.1 * Math.sin(angle * 13) +
    0.9 * Math.cos(angle * 23)
  );
}

/** @param f - Resolved grooming dimensions.
 * @returns Maximum radial loft in sculpt millimetres. This separates close
 * cuts from lifted roots without changing the actual skull dimensions.
 */
function loft(f: Face): number {
  const p = f.p;
  switch (p.hair) {
    case "buzz":
      return 1.9 + 2.8 * p.hairLength;
    case "fade":
      return 3 + 8 * p.hairLength;
    case "waves":
    case "long":
    case "bob":
      return 2;
    case "fringe":
    case "crop":
      return 4.4 + 4 * p.hairVolume + 4 * p.hairLength;
    case "quiff":
      return 12 + 16 * p.hairVolume + 7 * p.hairLength;
    case "undercut":
    case "receding":
    case "swept":
      return 7 + 11 * p.hairVolume + 5 * p.hairLength;
    case "curly":
      return 11 + 18 * p.hairVolume + 8 * p.hairLength;
    default:
      return 4.5 + 5 * p.hairVolume;
  }
}

/** @param style - Selected haircut. @returns Whether to brush the locks
 * away from the parting and add a small crest above the frontal roots. */
function brushed(style: string): boolean {
  return style === "swept" || style === "receding" || style === "quiff" || style === "undercut";
}

/**
 * @param f - Reference frame.
 * @param a - Angle around the hairline.
 * @param v - Arc coordinate from root at zero to crown at one.
 * @param offset - Extra lift for ribbons on the underlayer.
 * @returns Scalp-following loft. The last ring converges to one actual pole.
 * The vertical normal component rises as a function of height so that hair
 * follows the back of the head even below the ear line.
 */
function scalp(f: Face, a: number, v: number, offset = 0): V {
  const p = f.p,
    swept = brushed(p.hair),
    clipped = p.hair === "fade" || p.hair === "undercut",
    curly = p.hair === "curly";
  // Raise the back of a faded cut by up to 32 mm. A tighter
  // undercut keeps the sideburn while exposing the lower nape.
  const parted = p.hair === "long" || p.hair === "waves" || p.hair === "bob";
  // Keep the foundation behind the natural V of a parted curtain.
  const h =
    hairline(a, p.hair === "receding", p.hairPart) +
    (clipped ? 32 * ramp(-Math.cos(a)) : 0) +
    (parted ? 3 * Math.max(0, Math.cos(a)) ** 4 : 0);
  if (p.headwear !== "none") {
    // Stop at the inside of the band. A full crown would both cost
    // unnecessary triangles and protrude through tighter headwear.
    // Where the frontal hairline is already above the opening, both
    // ends of this strip live under the fabric.
    const y = mix(Math.min(h, seat(a) + 2), seat(a) + 11, v);
    const [x, , z] = f.shell(a, y);
    const reach = mix(-0.8, Math.min(6, loft(f)), ramp(v / 0.38));
    return [x + reach * Math.sin(a), y, z + reach * Math.cos(a)];
  }
  const y = mix(h, 230, Math.sin((v * Math.PI) / 2));
  const fore = Math.max(0, Math.cos(a));
  // Brush the front away from the part. Radius diminishes near the pole,
  // where the azimuth is undefined and angular detail must disappear.
  const q = p.hairPart - 0.5;
  // Rotate the fibres back from each temple instead of forming
  // parallel seams from nape to pole. Use a vertical mask rather
  // than the whole v arc for the sweep so neighbouring side roots
  // of different elevations are carried in the same direction.
  const rise = ramp((y - 143) / 64);
  const flow = Math.sin(a) * (swept ? 0.94 : 0.48);
  const part = swept ? -1.8 * q * fore * fore : 0;
  const b =
    a +
    flow * rise * 0.62 +
    rise * part +
    p.hairWave * 0.055 * Math.sin(7 * v + 3 * a) * Math.sin(Math.PI * v);
  const [x, , z] = f.shell(b, y);
  const up = ramp((y - 144) / 86);
  const radial = Math.sqrt(Math.max(0, 1 - up * up));
  // Superpose two incommensurate groups on a curl. Smaller,
  // slower variations break up the uninterrupted planes of a
  // combed cut without scalloping the ear cutout.
  const tufts = curly
    ? 3.4 * Math.sin(7 * a + 8 * v) + 2.8 * Math.sin(9 * a - 9 * v)
    : 1.4 * Math.cos(6 * a + 4 * v) + 0.8 * Math.sin(13 * a + 3 * v);
  const quiff = p.hair === "quiff";
  const crest = swept
    ? fore ** 2 * bell(v - 0.26, 0.28) * ((quiff ? 18 : 7) + 7 * p.hairLength)
    : 0;
  // Retain a few millimetres of clipped pile below the broad ridge
  // of an undercut. The longer top only blooms above the temples.
  const side = clipped ? 0.14 + 0.86 * ramp((y - 178) / 28) : 0.22 + 0.78 * ramp((y - 153) / 58);
  const raise = loft(f);
  // Preserve a little more than a millimetre at the ear so a
  // shallow chord between samples clears even the close-cut shell.
  const pile = Math.max(1.65, raise * side + crest + radial * tufts * side);
  const amount = mix(-0.65, pile, ramp(v / 0.15)) + offset;
  const sweep = swept ? 1 : 0;
  // A smooth backwards shift moves the swirl off the pole without
  // changing the frontal roots, including the tight gathered styles.
  const backSweep = 9 * sweep + 4;
  if (v === 1) return [0, 230 + raise, -6 - backSweep];
  return [
    x + radial * amount * Math.sin(b) - q * crest,
    y + up * amount,
    z + radial * amount * Math.cos(b) - backSweep * up * up,
  ];
}

/**
 * @param m - Hair material writer.
 * @param f - Portrait frame.
 * @param lod - Requested detail.
 * Generate one continuous opaque foundation. The root starts slightly
 * underneath the skin, eliminating a visible floating gap at the forehead.
 */
function cap(m: Mesh, f: Face, lod: Level): void {
  const buzz = f.p.hair === "buzz" || f.p.hair === "fade",
    covered = f.p.headwear !== "none";
  m.grid(
    (covered ? ([48, 32, 20] as const) : ([72, 45, 32] as const))[lod],
    (covered ? ([6, 4, 3] as const) : ([15, 10, 8] as const))[lod],
    (s, v) => {
      const angle = turn * s,
        // Compensate for the inward sagitta of a coarser chord.
        // At 32 columns around an 80 mm head the circular term
        // is 80(1−cos(π/32)) ≈ 0.4 mm. The changing sagittal
        // sections and varying root elevations require more
        // clearance. Keep the starting edge buried at all levels.
        at = scalp(f, angle, v, ([0, 0.5, 1.9] as const)[lod] * ramp(v / 0.12) * (1 - v));
      // Shorter sides expose more of the scalp tone. The light
      // changes by latitude to avoid a hard painted horizontal stripe.
      const fade =
        f.p.hair === "fade" || f.p.hair === "undercut" ? 1 - ramp((at[1] - 106) / 79) : 0;
      const shade =
        (buzz ? 1.19 : 0.77) *
        (1 + 1.55 * fade) *
        (0.77 + 0.23 * ramp(v / 0.24)) *
        (1 + 0.12 * Math.cos(29 * angle + 2 * v) + 0.08 * Math.sin(19 * angle - v));
      return m.weld(f.pos(at), "head", {}, fibre(shade));
    },
    true,
  );
}

/**
 * @param m - Material stream.
 * @param f - Portrait frame.
 * @param lod - Requested detail.
 * A tapered ribbon samples the same shell as the cap. Its convex centre
 * catches light, the edges sink into the foundation, and alternating phase
 * offsets break up the silhouette. Curl variation comes from local winding.
 */
function locks(m: Mesh, f: Face, lod: Level): void {
  const p = f.p,
    curly = p.hair === "curly",
    swept = brushed(p.hair);
  // Shared angular samples leave budget for a second, much finer
  // fringe of edge hairs on the near model only.
  const count = ([53, 27, 14] as const)[lod];
  for (let i = 0; i < count; i++) {
    const centre = ((i + 0.16 * Math.sin(i * 5.2)) / count) * turn,
      phase = Math.sin(i * 41.77);
    const width = (turn / count) * (0.81 + 0.25 * phase);
    const length = 0.77 + 0.14 * phase;
    const clipped = p.hair === "undercut";
    // Skip side ribbons below an undercut, otherwise they would
    // visually rebuild the exact region that was shaved away.
    const root = clipped ? 0.06 + 0.42 * ramp(0.75 - Math.cos(centre)) : 0.012;
    const height = (curly ? 5.7 : swept ? 4 : 2.7) * (0.72 + p.hairVolume * 0.56);
    m.grid(2, (curly ? ([14, 8, 4] as const) : ([10, 6, 3] as const))[lod], (s, v) => {
      const arc = (s - 0.5) * 2;
      const drift = curly ? 0.091 * Math.sin(9 * v + 3 * phase) : 0.051 * Math.sin(8 * v + phase);
      const angle = centre + width * arc * (1 - 0.47 * v) + drift;
      const lift = height * (1 - arc * arc) * Math.sin(Math.PI * v) ** 0.46 - 0.45;
      const at = scalp(f, angle, mix(root, Math.max(length, root + 0.26), v), lift);
      const tone = (0.96 + 0.24 * phase - 0.45 * arc * arc) * (0.68 + 0.5 * Math.sin(Math.PI * v));
      return m.vertex(f.pos(at), "head", {}, fibre(tone));
    });
    if (lod !== 0) continue;
    // A fine tapered wisp rises above each primary lock. The
    // envelope vanishes at both contacts, leaving the middle free
    // to break the silhouette without separate draw calls.
    m.grid(1, 6, (u, v) => {
      const swing = Math.sin(Math.PI * v);
      const a =
        centre + phase * 0.05 + swing * (0.058 * Math.cos(5 * v + phase) + 0.022 * (u - 0.5));
      const lift = (height + 2.4 + 1.6 * phase) * swing - 0.5;
      const at = scalp(f, a, mix(root, 0.62 + 0.16 * phase, v), lift);
      return m.weld(f.pos(at), "head", {}, fibre(0.96 + 0.32 * phase));
    });
  }
}

/**
 * @param f - Portrait and style controls.
 * @param side - Side of the parting.
 * @param u - Across the curtain, from the forelock to the nape.
 * @param v - Along a fibre from parting to tip.
 * @param inside - Signed shell thickness, zero on the outside, one underneath.
 * @returns A point on one continuous side of bob or long hair. The upper
 * quarter ellipse rotates from the sagittal part to the temple. Below
 * the cheek it descends tangentially. Back hair clears the neck.
 */
function drape(f: Face, side: Side, u: number, v: number, inside: number): V {
  const p = f.p,
    short = p.hair === "bob";
  // Curve the front curtain inward at cheek level then release
  // the lower hair toward the shoulder. The angular interpolation
  // preserves a common back edge at π on both sides.
  const waves = p.hair === "waves";
  const a = mix(
    0.63 + 0.08 * p.hairPart + 0.24 * ramp((v - 0.15) / 0.29) - 0.09 * bell(v - 0.62, 0.16),
    Math.PI,
    u,
  );
  const radius = 73 * (0.91 + 0.18 * p.faceWidth);
  const volume = 9 + 12 * p.hairVolume;
  // Bring the independently phased left and right sheets to a common
  // sagittal centre at the nape. Opposing waves otherwise leave a slot
  // through the hair even when the crown is covered.
  const phase = side * ramp((1 - u) / 0.24);
  const wave =
    Math.sin((waves ? 19 : 10) * v + 8 * u + phase) * ((waves ? 0.95 : 0.18) + 0.94 * p.hairWave);
  const rib = Math.cos(69 * u + wave);
  const fall = ramp((v - 0.32) / 0.68);
  const long = short ? 35 - 57 * p.hairLength : -13 - 124 * p.hairLength;
  const end =
    long + (short ? 9 : 22) * (0.5 + 0.5 * Math.sin(23 * u + phase)) + (short ? 3 : 6) * rib;
  const part = 47 * (p.hairPart - 0.5) * (1 - u);
  const rootZ = 88 * Math.cos(a) - 5;
  // The roots fan out from a parting that reaches the forehead.
  // Lowering the front edge keeps the underlayer behind the hairline.
  const edge = bell(u, 0.16);
  // Give either bank of the part a little lift. Both sides share
  // one dark root instead of a flat sheet stretched across the skull.
  // Lift the banks over the cap while leaving a narrow parting.
  // More clearance at the forehead prevents the dome from breaking
  // through the sheet in the middle of a long central part.
  const rootY =
    233 + volume - 41 * (rootZ / 88) ** 2 + 7 * edge - (4.6 + 0.4 * edge) * bell(v, 0.074);
  const fringe = edge * bell(v, 0.23);
  const phi = (Math.min(1, v / 0.43) * Math.PI) / 2;
  const arc = Math.sin(phi);
  // Only a thin return is needed at the hem. Above the eye, roll
  // it inward to cover the roots of the separate face-framing locks.
  // This fills the crescent between the sheet and the temple.
  const lining = edge * bell(v - 0.3, 0.22);
  const lift =
    1.35 * rib + 5 * wave + 2.6 * Math.sin(23 * u + phase) - inside * (6 + 4 * fall + 10 * lining);
  const flare = short ? -8 * fall : 6 * fall;
  const span = (radius + volume + lift + flare) * Math.sin(a);
  const x =
    mix(part, side * span, arc) +
    side *
      (7 * wave * fall * ramp((1 - u) / 0.24) +
        (3 * bell(v - 0.22, 0.14) - 8 * bell(v - 0.81, 0.16)) * edge * ramp(v / 0.1));
  const y =
    (v <= 0.43 ? 144 + (rootY - 144) * Math.cos(phi) : mix(144, end, (v - 0.43) / 0.57)) -
    // The Gaussian and quarter ellipse both have zero derivative
    // at the part. A shared horizontal tangent prevents a sharp
    // central wedge even when the part is well off centre.
    // A single broad arch lifts at most 5 mm at each temple.
    // Its flat derivative at the part also survives a coarser grid.
    (46 - 5 * ramp(v / 0.17)) * fringe -
    inside * 6 * lining;
  const z =
    mix(rootZ, (103 + volume + lift) * Math.cos(a) - 6, arc) -
    fall * (short ? 4 : 18) * ramp((u - 0.15) / 0.51) +
    4 * fall * edge +
    31 * fringe -
    inside * 9 * lining;
  // Round the outer sheet around the ear. Moving the inner return by
  // the same amount maintains thickness at the highest wave setting.
  const clearance = (f.ring(98)[1] + 19 + 6 * p.earAngle) * side;
  const covered = ramp((170 - y) / 43) * ramp((y - 29) / 33) * ramp((52 - Math.abs(z)) / 29);
  const room = Math.max(0, side * (clearance - x) - inside * 7);
  if (p.headwear !== "none") {
    // Slide the upper curtain under the fitted opening, with the same
    // sinusoidal angular chart as the hat. Below the ear the original
    // wave and free tip are unchanged. Keep 3 mm between the returns.
    const fit = ramp((y - 118) / 39);
    const [rootX, , rootZ] = f.shell(side * a, seat(a));
    const thickness = 6 - 3 * inside;
    return [
      mix(x + side * room * covered, rootX + side * thickness * Math.sin(a), fit),
      y,
      mix(z, rootZ + thickness * Math.cos(a), fit),
    ];
  }
  return [x + side * room * covered, y, z];
}

/**
 * @param d - Construction draft.
 * @param f - Portrait frame.
 * @param side - Parting side.
 * The return surface and both hems give the visible silhouette thickness. No
 * transparency sorting, loose hair simulation or separate strand draws.
 */
function curtain(d: Draft, f: Face, side: Side): void {
  const id = side > 0 ? "hair.left" : "hair.right";
  d.part(id, "hair", "hair", f.pos(drape(f, side, 0.12, 0.44, 0)), "hair", 2, (m, lod) => {
    const covered = f.p.headwear !== "none";
    // With a hat only the hanging portion is visible. At 0.35 the
    // quarter ellipse is still high enough to overlap the inner band.
    const root = covered ? 0.35 : 0;
    const n = ([36, 20, 11] as const)[lod],
      rows = (covered ? ([11, 7, 4] as const) : ([17, 10, 6] as const))[lod];
    /** @param u - Cross-strand coordinate. @param v - Fibre coordinate.
     * @param inside - Outer or return surface. @returns Shared hem index.
     */
    function hair(u: number, v: number, inside: number): number {
      const at = drape(f, side, u, mix(root, 1, v), inside);
      const tone =
        (1 - 0.42 * inside) *
        (covered ? 1 : 1 - 0.56 * bell(v, 0.045)) *
        (0.9 + 0.27 * Math.cos(69 * u) + 0.21 * Math.sin(109 * u)) *
        (0.72 + 0.35 * Math.sin(v * Math.PI));
      return m.weld(f.pos(at), "head", {}, fibre(tone));
    }
    m.grid(n, rows, (u, v) => hair(u, v, 0), false, side > 0);
    // Start the return where the sheet clears the forehead, about
    // one quarter of its length. A tucked curtain starts below the
    // crown already, so its entire length can be visible from inside.
    const first = covered ? 0 : Math.floor(rows * 0.26);
    m.grid(n, rows - first, (u, v) => hair(u, mix(first / rows, 1, v), 1), false, side < 0);
    m.grid(n, 1, (u, v) => hair(u, 1, v), false, side > 0);
    m.grid(rows, 1, (u, v) => hair(0, u, v), false, side < 0);
    // A small family of tapered temple locks opens the cheek contour.
    // Give each a different end height and phase along the same guide.
    const locks = ([7, 4, 2] as const)[lod];
    for (let i = 0; i < locks; i++) {
      const phase = 1.2 * i + side;
      m.grid(
        2,
        ([15, 9, 5] as const)[lod],
        (u, v) => {
          const t = mix(covered ? root : 0.025, 0.68 + 0.052 * i + 0.02 * side, v);
          const [x, y, z] = drape(f, side, 0, t, 0);
          const w = Math.sin(Math.PI * v) ** 0.71;
          const s = (u - 0.5) * 2;
          // Sweep loose strands along the forehead. Return the tips
          // into the side sheet rather than dangling over the eyes.
          const shift = (1.55 * i + 5 * Math.sin(9 * v + phase) + 5 * bell(v - 0.23, 0.19)) * w;
          const r = (0.8 + 0.63 * i) * w + 0.06;
          const at: V = [
            x + side * (s * r - shift),
            y - 2 * w,
            // Start inside the rolled edge. Bring the locks forward
            // only below it so the side silhouette has no spikes.
            z - 0.8 + w * (1.5 + 1.1 * i + 2.5 * Math.sin(8 * v + phase)) + r * (1 - s * s),
          ];
          return m.vertex(
            f.pos(at),
            "head",
            {},
            fibre(0.89 + 0.21 * Math.sin(phase) - 0.34 * s * s),
          );
        },
        false,
        side > 0,
      );
    }
  });
}

/**
 * @param d - Construction draft.
 * @param f - Portrait frame.
 * A knot uses a gathered sphere at the high occiput. A tail continues
 * behind the nape on a bent, tapering path. Surface flutes suggest the
 * way a group of locks converges at a tie.
 */
function gathered(d: Draft, f: Face): void {
  const p = f.p,
    knot = p.hair === "bun";
  // A gathered style moves to the nape when worn under a hat. Even
  // the top of the 43 mm knot then stays below the rear opening.
  const base: V =
    p.headwear !== "none" ? [0, knot ? 91 : 121, -99] : knot ? [0, 212, -62] : [0, 173, -88];
  d.part("hair.gather", "hair", "hair", f.pos(base), "hair", 2, (m, lod) => {
    m.grid(
      ([32, 18, 9] as const)[lod],
      ([15, 9, 5] as const)[lod],
      (s, v) => {
        const phase = s * turn;
        const a = phase + 2.3 * v;
        const w = Math.sin(Math.PI * v);
        const r =
          (knot ? 34 + 14 * p.hairLength : 17 + 13 * p.hairVolume) *
          (1 + 0.085 * Math.cos(11 * phase)) *
          (knot ? w : w ** 0.5 * (0.84 + 0.31 * v));
        const x = r * Math.sin(a) + p.hairWave * 16 * Math.sin(9 * v) * w;
        const y = knot
          ? base[1] - r * 0.21 + 43 * Math.cos(Math.PI * v)
          : base[1] + 27 * w - (126 + 111 * p.hairLength) * v;
        const z = base[2] + r * Math.cos(a) - (knot ? 0 : 51 * ramp(v / 0.41) + 8 * w);
        const shade = 0.92 + 0.27 * Math.sin(13 * phase) - 0.25 * Math.cos(v * turn);
        return m.weld(f.pos([x, y, z]), "head", {}, fibre(shade));
      },
      true,
      true,
    );
  });
}

/** @param d - Current construction draft. @param f - Shared scalp frame.
 * A bald selection omits the entire tree. One or two optional groups use
 * the same material stream and remain separately pickable.
 */
export function hairstyle(d: Draft, f: Face): void {
  const style = f.p.hair;
  headwear(d, f);
  if (style === "bald") return;
  const loose = style === "long" || style === "bob" || style === "waves";
  const covered = f.p.headwear !== "none";
  const datum: V = covered ? [0, 120, -100] : [0, 230, -6];
  d.part("hair", "hair", "head", f.pos(datum), "hair", 2, (m, lod) => {
    cap(m, f, lod);
    if (lod < 2 && !covered && !loose && style !== "buzz" && style !== "fade") locks(m, f, lod);
  });
  if (style === "fringe" && !covered) {
    d.part("hair.fringe", "hair", "hair", f.pos([0, 168, 94]), "hair", 2, (m, lod) => {
      bangs(m, f, lod);
    });
  }
  if (style === "braid") braid(d, f);
  if (loose) for (const side of [-1, 1] as const) curtain(d, f, side);
  if (style === "ponytail" || style === "bun") gathered(d, f);
}
