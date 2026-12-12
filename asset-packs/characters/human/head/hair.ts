import type { Draft, Mesh, V } from "../mesh";
import { headwear, seat } from "./headwear";
import { type Face, type Level, type Side, bell, mix, ramp } from "./frame";

/** One turn in radians. All angular charts start at the centre of the forehead. */
const turn = 2 * Math.PI;

/** @param light - Linear strand brightness.
 * @returns A slightly warm common multiplier, independent of the chosen dye.
 */
function fibre(light: number): V {
  return [light, light * 0.98, light * 0.97];
}

/**
 * @param angle - Signed angle around the head in radians.
 * @returns Hairline elevation. A frontal peak, recessed temples, sideburns,
 * ear cutouts and the nape form one periodic function without cut seams.
 */
function hairline(angle: number): number {
  const a = Math.acos(Math.cos(angle));
  return (
    184 -
    3 * bell(a, 0.22) -
    9 * bell(a - 0.8, 0.17) -
    49 * ramp((a - 0.68) / 0.62) -
    29 * bell(a - 1.26, 0.13) -
    65 * ramp((a - 1.64) / 0.55) +
    2 * Math.cos(angle * 11)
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
    case "long":
    case "bob":
      return 2;
    case "crop":
      return 4.4 + 4 * p.hairVolume + 4 * p.hairLength;
    case "swept":
      return 7 + 11 * p.hairVolume + 5 * p.hairLength;
    case "curly":
      return 11 + 18 * p.hairVolume + 8 * p.hairLength;
    default:
      return 4.5 + 5 * p.hairVolume;
  }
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
    swept = p.hair === "swept",
    curly = p.hair === "curly";
  const h = hairline(a);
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
  const b =
    a +
    Math.sin(v * Math.PI) * (swept ? 1.12 * (1 - 2 * p.hairPart) : 0.08) +
    p.hairWave * 0.063 * Math.sin(7 * v + 3 * a) * Math.sin(Math.PI * v);
  const [x, , z] = f.shell(b, y);
  const up = ramp((y - 144) / 86);
  const radial = Math.sqrt(Math.max(0, 1 - up * up));
  const tufts = curly ? 3 * Math.sin(10 * a + 8 * v) + 3 * Math.sin(11 * a - 9 * v) : 0;
  const crest = swept ? fore * bell(v - 0.27, 0.32) * (6 + 5 * p.hairLength) : 0;
  const side = 0.42 + 0.58 * ramp((y - 117) / 89);
  const raise = loft(f);
  const amount = mix(-0.75, raise * side + crest + radial * tufts, ramp(v / 0.18)) + offset;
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
  const buzz = f.p.hair === "buzz",
    covered = f.p.headwear !== "none";
  m.grid(
    (covered ? ([48, 32, 20] as const) : ([72, 42, 24] as const))[lod],
    (covered ? ([6, 4, 3] as const) : ([15, 10, 6] as const))[lod],
    (s, v) => {
      const angle = turn * s,
        at = scalp(f, angle, v);
      const shade =
        (buzz ? 1.26 : 0.74) *
        (0.71 + 0.29 * ramp(v / 0.24)) *
        (1 + 0.18 * Math.cos(29 * angle + 2 * v) + 0.11 * Math.sin(19 * angle - v));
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
    swept = p.hair === "swept";
  const count = ([62, 29, 16] as const)[lod];
  for (let i = 0; i < count; i++) {
    const centre = (i / count) * turn,
      phase = Math.sin(i * 41.77);
    const width = (turn / count) * (0.73 + 0.14 * phase);
    const length = 0.81 + 0.13 * phase;
    const height = (curly ? 5.5 : swept ? 3.4 : 2.2) * (0.72 + p.hairVolume * 0.56);
    m.grid(([3, 3, 2] as const)[lod], ([10, 6, 3] as const)[lod], (s, v) => {
      const arc = (s - 0.5) * 2;
      const drift = curly ? 0.096 * Math.sin(9 * v + 2 * phase) : 0.032 * Math.sin(9 * v + phase);
      const angle = centre + width * arc * (1 - 0.47 * v) + drift;
      const lift = height * (1 - arc * arc) * Math.sin(Math.PI * v) ** 0.46 - 0.45;
      const at = scalp(f, angle, 0.01 + v * length, lift);
      const tone = (0.96 + 0.24 * phase - 0.45 * arc * arc) * (0.68 + 0.5 * Math.sin(Math.PI * v));
      return m.vertex(f.pos(at), "head", {}, fibre(tone));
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
  const a = mix(0.7 + 0.09 * p.hairPart + 0.19 * ramp((v - 0.18) / 0.34), Math.PI, u);
  const radius = 73 * (0.91 + 0.18 * p.faceWidth);
  const volume = 9 + 12 * p.hairVolume;
  // Bring the independently phased left and right sheets to a common
  // sagittal centre at the nape. Opposing waves otherwise leave a slot
  // through the hair even when the crown is covered.
  const phase = side * ramp((1 - u) / 0.24);
  const wave = Math.sin(10 * v + 8 * u + phase) * (0.16 + 0.94 * p.hairWave);
  const rib = Math.cos(69 * u + wave);
  const fall = ramp((v - 0.32) / 0.68);
  const long = short ? 35 - 57 * p.hairLength : -13 - 124 * p.hairLength;
  const end = long + (short ? 9 : 22) * (0.5 + 0.5 * Math.sin(23 * u + phase)) + 9 * rib;
  const part = 47 * (p.hairPart - 0.5) * (1 - u);
  const rootZ = 88 * Math.cos(a) - 5;
  // The roots fan out from a parting that reaches the forehead.
  // Lowering the front edge keeps the underlayer behind the hairline.
  const edge = bell(u, 0.16);
  const rootY = 232 + volume - 44 * (rootZ / 88) ** 2;
  const fringe = edge * bell(v, 0.15);
  const phi = (Math.min(1, v / 0.43) * Math.PI) / 2;
  const arc = Math.sin(phi);
  const lift = 1.35 * rib + 5 * wave + 2.6 * Math.sin(23 * u + phase) - inside * (6 + 4 * fall);
  const flare = short ? -8 * fall : 6 * fall;
  const span = (radius + volume + lift + flare) * Math.sin(a);
  const x =
    mix(part, side * span, arc) +
    side * (7 * wave * fall * ramp((1 - u) / 0.24) + 5 * bell(v - 0.22, 0.14) * edge);
  const y =
    (v <= 0.43 ? 144 + (rootY - 144) * Math.cos(phi) : mix(144, end, (v - 0.43) / 0.57)) -
    35 * fringe;
  const z =
    mix(rootZ, (103 + volume + lift) * Math.cos(a) - 6, arc) -
    fall * (short ? 4 : 18) * ramp((u - 0.15) / 0.51) +
    4 * fall * edge +
    20 * fringe;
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
        (0.9 + 0.27 * Math.cos(69 * u) + 0.21 * Math.sin(109 * u)) *
        (0.72 + 0.35 * Math.sin(v * Math.PI));
      return m.weld(f.pos(at), "head", {}, fibre(tone));
    }
    m.grid(n, rows, (u, v) => hair(u, v, 0), false, side > 0);
    // Only the portion hanging free below the cheek needs an inner return.
    const first = covered ? 0 : Math.floor(rows * 0.31);
    m.grid(n, rows - first, (u, v) => hair(u, mix(first / rows, 1, v), 1), false, side < 0);
    m.grid(n, 1, (u, v) => hair(u, 1, v), false, side > 0);
    m.grid(rows, 1, (u, v) => hair(0, u, v), false, side < 0);
    // A small family of tapered temple locks opens the cheek contour.
    // Give each a different end height and phase along the same guide.
    const locks = ([3, 2, 1] as const)[lod];
    for (let i = 0; i < locks; i++) {
      const phase = 1.2 * i + side;
      m.grid(
        2,
        ([15, 9, 5] as const)[lod],
        (u, v) => {
          const t = mix(covered ? root : 0.025, 0.77 + 0.075 * i + 0.02 * side, v);
          const [x, y, z] = drape(f, side, 0, t, 0);
          const w = Math.sin(Math.PI * v) ** 0.71;
          const s = (u - 0.5) * 2;
          const shift = (6 + 3 * i + 4 * Math.sin(9 * v + phase)) * w;
          const r = (2.9 + 0.55 * i) * w + 0.06;
          const at: V = [
            x + side * (s * r - shift),
            y - 2 * w,
            z + 1.1 + w * (3 + 2 * i + 3 * Math.sin(8 * v + phase)) + r * (1 - s * s),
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
  const loose = style === "long" || style === "bob";
  const covered = f.p.headwear !== "none";
  const datum: V = covered ? [0, 120, -100] : [0, 230, -6];
  d.part("hair", "hair", "head", f.pos(datum), "hair", 2, (m, lod) => {
    cap(m, f, lod);
    if (lod < 2 && !covered && !loose && style !== "buzz") locks(m, f, lod);
  });
  if (loose) for (const side of [-1, 1] as const) curtain(d, f, side);
  if (style === "ponytail" || style === "bun") gathered(d, f);
}
