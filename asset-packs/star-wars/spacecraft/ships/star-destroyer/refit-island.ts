import type { Vec3 } from "@scenurgy/contracts";
import { skin } from "./layout";
import { inset, plate } from "./fascia";
import type { Skin } from "./fascia";
import type { ImperialMesh } from "./mesh";
import type { Paint } from "./materials";
import { bridgeCasingRims } from "../../../levels/venator/replacement-bridge/shell";
import { commandBridgePoint, commandFasciaZ, commandSocket } from "./bridge-datum";
import { serviceBands } from "./refit-bands";

/**
 * Half plans in (absolute X, Z) metres. Across the photographs, the front
 * of each storey is a broad cut-off platform that widens in steps, not a
 * smaller copy of the hull's triangular outline. Put a straight 136 m face
 * at the foot, then step the shoulders back on each side, keeping both
 * corners of every pitched roof at distinct Z stations for the ruled loft.
 * The widest 500 m footprint fits the 790 m beam beneath it. Each plan
 * tapers aft around the same support; none alters the signed dock datum.
 */
export const deckEnds = {
  terraceBase: [
    [0, 54],
    [68, 52],
    [134, 10],
    [152, -85],
    [190, -92],
    [213, -251],
    [225, -261],
    [250, -538],
    [237, -610],
    [196, -644],
    [0, -656],
  ],
  terraceMiddle: [
    [0, -112],
    [72, -114],
    [100, -148],
    [148, -153],
    [172, -226],
    [185, -438],
    [205, -453],
    [198, -575],
    [171, -604],
    [0, -628],
  ],
  terraceCrown: [
    [0, -226],
    [56, -228],
    [81, -263],
    [117, -272],
    [128, -352],
    [144, -365],
    [150, -576],
    [121, -603],
    [0, -617],
  ],
} as const;

/**
 * Project a pair of rails along the front and back of a tapered neck.
 * On the wider cheeks, leave a broad piece of cladding around three
 * thin slots. In the reference these are almost edge-on at fleet scale.
 * @param m - Writer bound to the spine or neck.
 * @param wall - Bilinear contact patch on a full-height unchamfered face.
 * @param out - Horizontal direction off that face.
 * @param i - Perimeter side: 0/4 aft/fore, 2/6 transverse.
 */
export function pylonCladding(m: ImperialMesh, wall: Skin, out: Vec3, i: number): void {
  if (i === 2 || i === 6) {
    for (let j = 0; j < 3; j++) {
      const v = 0.43 + j * 0.09;
      const recess = plate(m, "steel", out, inset(wall, 0.37, v, 0.64, v + 0.039), 0.21);
      if (m.level === 0) plate(m, "plate", out, inset(recess, 0.02, 0.73, 0.98, 0.99), 0.24);
    }
    return;
  }
  plate(m, "steel", out, inset(wall, 0.3, 0.03, 0.7, 0.97), 0.24);
  for (const u of [0.17, 0.71])
    plate(m, "plate", out, inset(wall, u, 0.01, u + 0.12, 0.99), 2.3, "slate");
  if (m.level === 0) {
    for (const u of [0.34, 0.47, 0.6])
      plate(m, "ash", out, inset(wall, u, 0.05, u + 0.04, 0.96), 1.4, "slate");
    for (const v of [0.23, 0.68])
      plate(m, "slate", out, inset(wall, 0.29, v, 0.71, v + 0.06), 2, "steel");
  }
}

/** The original 35 m domes sit on a lattice in the supplied front view.
 * Sweep narrow vertical webs around a darker inner support. Each end
 * penetrates the roof or housing, so no visible caps or loose wires.
 * @param m - Addressed port or starboard sensor.
 * @param ring - Existing sensor-local polar mapping, heights in hull metres.
 * @param n - 12 azimuths close, 8 at middle range.
 */
export function domeCage(
  m: ImperialMesh,
  ring: (i: number, r: number, h: number) => Vec3,
  n: number,
): void {
  const center = ring(0, 0, 0);
  for (let i = 0; i < n; i++) {
    const a = ring(i, 7, 290),
      b = ring(i + 1, 7, 290);
    const out: Vec3 = [a[0] - center[0], 0, a[2] - center[2]];
    m.face("steel", out, a, b, ring(i + 1, 7, 313), ring(i, 7, 313));
    // The skirt at Y=290 seats within the wing. At Y=317 the 14 m
    // rim is inside the dome, below its equatorial radius of 17.5 m.
    const s = i + 0.16;
    const wall: Skin = [ring(i, 15, 290), ring(s, 15, 290), ring(s, 14, 317), ring(i, 14, 317)];
    const mag = Math.hypot(out[0], out[2]);
    plate(m, "pearl", [out[0] / mag, 0, out[2] / mag], wall, 0.89, "slate");
    if (m.level === 0) {
      const lo = i % 2 === 0 ? i + 0.16 : i + 1;
      const hi = i % 2 === 0 ? i + 1 : i + 0.16;
      const diagonal: Skin = [
        ring(lo, 14, 294),
        ring(lo + 0.13, 14, 294),
        ring(hi + 0.13, 14, 315),
        ring(hi, 14, 315),
      ];
      plate(m, "ash", [out[0] / mag, 0, out[2] / mag], diagonal, 0.63, "steel");
    }
  }
}

/** @param m - Refitted facade job, scoped to bridgeCore.
 * @param wall - One half of the original inset central wall, starting at x=0.
 * A real opening replaces the original dark panel and its boxes. Keep the
 * neighbouring strip, bottom and top; never draw a hidden quad behind glass. */
export function bridgeSocket(
  m: ImperialMesh,
  seed: number,
  address: number,
  front: Vec3,
  wall: Skin,
): void {
  const [a, b, c, d] = wall;
  const { halfWidth, sillY, headerY } = commandSocket;
  const sign = Math.sign(b[0]);
  const at = (x: number, y: number): Vec3 => [sign * x, y, commandFasciaZ(x)];
  const width = Math.abs(b[0]);
  const low0 = at(0, sillY),
    low1 = at(width, sillY);
  const high0 = at(0, headerY),
    high1 = at(width, headerY);
  m.face("dark", front, a, b, low1, low0);
  m.face("dark", front, high0, high1, c, d);
  const shoulder: Skin = [at(halfWidth, sillY), low1, high1, at(halfWidth, headerY)];
  m.face("dark", front, ...shoulder);
  // Refit the original service machinery only in the outside shoulder.
  // Leave the central roof and sill plates flush, without a second viewport.
  const blendU = halfWidth / width;
  serviceBands(m, seed, address, front, inset(wall, blendU, 0, 1, 1), true);
}

const planTurn = (a: Vec3, b: Vec3, c: Vec3) =>
  (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);

/** @param corners - One simple horizontal boundary in the XZ plan.
 * The curved forward edge turns more sharply at the visor shoulders than
 * the original hull seam. Joining by pairs of stations twists the narrow
 * quadrilaterals; triangulate the whole real cap instead of crossing edges. */
function planarCap(m: ImperialMesh, paint: Paint, up: 1 | -1, corners: readonly Vec3[]) {
  const ring = [...corners];
  const normal: Vec3 = [0, up, 0];
  const epsilon = 1e-8;
  // Remove only intervening straight-line points, preserving the crown's
  // actual breakpoints and the original diamond fascia's centre kink.
  for (let i = ring.length - 1; i >= 0; i--) {
    const n = ring.length;
    const a = ring[(i - 1 + n) % n]!,
      b = ring[i]!,
      c = ring[(i + 1) % n]!;
    if (Math.abs(planTurn(a, b, c)) <= epsilon) ring.splice(i, 1);
  }
  const twiceArea = ring.reduce(
    (sum, p, i) => sum + planTurn(ring[0]!, p, ring[(i + 1) % ring.length]!),
    0,
  );
  const orientation = Math.sign(twiceArea);
  if (!orientation || ring.length < 3) throw RangeError("Collapsed Imperial bridge cap");
  const turn = (a: Vec3, b: Vec3, c: Vec3) => orientation * planTurn(a, b, c);
  while (ring.length > 3) {
    let found = false;
    for (let i = 0; i < ring.length; i++) {
      const n = ring.length;
      const a = ring[(i - 1 + n) % n]!,
        b = ring[i]!,
        c = ring[(i + 1) % n]!;
      if (turn(a, b, c) <= epsilon) continue;
      if (
        ring.some(
          (p) =>
            p !== a &&
            p !== b &&
            p !== c &&
            turn(a, b, p) >= -epsilon &&
            turn(b, c, p) >= -epsilon &&
            turn(c, a, p) >= -epsilon,
        )
      )
        continue;
      m.face(paint, normal, a, b, c);
      ring.splice(i, 1);
      found = true;
      break;
    }
    if (!found) throw RangeError("Self-intersecting Imperial bridge cap");
  }
  m.face(paint, normal, ring[0]!, ring[1]!, ring[2]!);
}

/** Join the naturally projecting window band to the old, flat facade.
 * The upper/lower surfaces are horizontal, exactly below/above the room.
 * Only a short vertical skirt below the real apron closes the pressure
 * hull. Do not sweep a large visible cone to the sill or the upper glass. */
function commandCoaming(m: ImperialMesh): void {
  m.use("bridgeCore");
  const casing = bridgeCasingRims(m.level as 0 | 1 | 2);
  const { halfWidth, sillY, headerY } = commandSocket;
  const wall = (x: number, y: number): Vec3 => [x, y, commandFasciaZ(x)];
  const contour = (local: readonly Vec3[]) => {
    const p = local.map((at) => commandBridgePoint(at));
    // Both lifted rims must sit ahead of the old plate in plan. A mounting
    // change that drives either behind it would create a folded cap.
    if (p.some(([x, , z]) => z < commandFasciaZ(x) + 0.006))
      throw RangeError("Imperial bridge pressure lip penetrates the original facade");
    return p;
  };
  const top = contour(casing.head);
  const source = contour(casing.foot);
  const bottom = source.map(([x, , z]): Vec3 => [x, sillY, z]);
  for (const [rim, y, sign, paint] of [
    [top, headerY, 1, "ash"],
    [bottom, sillY, -1, "steel"],
  ] as const) {
    const perimeter = [...rim, wall(-halfWidth, y), wall(0, y), wall(halfWidth, y)];
    planarCap(m, paint, sign, perimeter);
  }
  for (let i = 1; i < bottom.length; i++) {
    const a = bottom[i - 1]!,
      b = bottom[i]!;
    const out: Vec3 = [0.5 * (a[0] + b[0]), 0, 1];
    m.face("slate", out, a, b, source[i]!, source[i - 1]!);
  }
  for (const [loc, sign] of [
    [0, 1],
    [-1, -1],
  ] as const) {
    const a = bottom.at(loc)!,
      b = top.at(loc)!;
    const out: Vec3 = [sign * 0.28, 0, 1];
    m.face("slate", out, wall(sign * halfWidth, sillY), a, b, wall(sign * halfWidth, headerY));
  }
}

/** Dress the original neck, shoulder fittings and aerial on the refit.
 * The new front coaming reserves real space for the interior behind it.
 * @param m - Existing bridge job; dimensions are hull-local metres. */
export function commandFittings(m: ImperialMesh): void {
  // Two asymmetric, splayed ramp housings overlap the gallery by a
  // few metres at each end. Interpolate in roof coordinates so both
  // feet meet the pitched armour rather than touching at the ridge only.
  for (const side of [-1, 1]) {
    const up: Vec3 = [0, 1, 0];
    for (const [owner, z, h, rise, half] of [
      ["terraceMiddle", -112, 40, 38, 39],
      ["terraceCrown", -226, 78, 36, 28],
    ] as const) {
      m.use(owner);
      const corner = (x: number, t: number, lift: number): Vec3 => [
        side * x,
        skin(x, t) + h + lift,
        t,
      ];
      const slope: Skin = [
        corner(0, z + 47, 0),
        corner(half, z + 47, 0),
        corner(half * 0.77, z - 3, rise),
        corner(0, z - 3, rise),
      ];
      const trim = plate(m, "slate", up, slope, 3.7, "steel");
      // Close the wedge's exposed side. Its rear disappears inside the
      // terrace; the front and ridge share the roof and reflected half.
      m.face("ash", [side, 0, 0], slope[1], slope[2], corner(half * 0.77, z - 3, 0));
      if (m.level === 2) continue;
      const cover = plate(m, "plate", up, inset(trim, 0.02, 0.09, 0.91, 0.87), 2.3, "ash");
      if (m.level === 0)
        for (let i = 0; i < 4; i++) {
          const u = 0.08 + i * 0.22;
          const vent = plate(m, "steel", up, inset(cover, u, 0.21, u + 0.1, 0.81), 0.34);
          plate(m, "ash", up, inset(vent, 0.15, 0.46, 0.82, 0.94), 0.54);
        }
    }
    m.use("terraceCrown");
    // Concentrate the maintenance trunks at the exposed edges of the
    // top deck. Both clear the base of the pylon at X=±33 m.
    if (m.level !== 2)
      for (const x of [48, 80]) {
        const p = (r: number, z: number): Vec3 => [side * r, skin(r, z) + 114, z];
        const rib: Skin = [p(x, -537), p(x + 8, -537), p(x + 4, -308), p(x - 3, -308)];
        const trunk = plate(m, "ash", up, rib, 2.4, "slate");
        if (m.level === 0)
          for (let i = 0; i < 5; i++) {
            const v = 0.04 + i * 0.19;
            plate(
              m,
              i % 2 === 0 ? "steel" : "pearl",
              up,
              inset(trunk, 0.1, v, 0.9, v + 0.12),
              0.43,
            );
          }
      }
  }
  commandCoaming(m);
  if (m.level === 2) return;
  const face: Vec3 = [0, 0, 1];
  // Retain a smaller mechanical comb underneath the bridge, below the room's
  // lowest pit. End the external fixtures clear of the actual viewing path.
  const spine: Skin = [
    [-6.0, 252, commandFasciaZ(6)],
    [6.0, 252, commandFasciaZ(6)],
    [8.9, 278.5, commandFasciaZ(8.9)],
    [-8.9, 278.5, commandFasciaZ(8.9)],
  ];
  const post = plate(m, "steel", face, spine, 0.82, "slate");
  for (const u of [0.03, 0.8])
    plate(m, "plate", face, inset(post, u, 0.03, u + 0.17, 0.98), 0.77, "ash");
  if (m.level !== 0) return;
  for (let j = -5; j <= 5; j++) m.block("ash", [j * 1.22, 269, -456.25], [0.66, 8, 1.65]);
  m.use("bridgeAerial");
  for (const sign of [-1, 1]) {
    // Step the support directly onto the sloped roof. Leave clear sky
    // through the 30 m central opening and between the original mast ribs.
    m.block("steel", [sign * 23, 316, -504], [5.2, 11, 3]);
    m.block("slate", [sign * 23, 319, -502], [8.4, 1.6, 3]);
    m.block("pearl", [sign * 23, 312, -504], [14, 2.3, 8]);
    m.block("ash", [sign * 35, 306, -510], [13, 8, 16]);
  }
  for (let i = -6; i <= 6; i++) m.block("slate", [i * 7.5, 333, -510], [1.5, 2.9, 8]);
}
