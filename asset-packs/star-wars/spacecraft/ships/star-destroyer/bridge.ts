import type { Vec3 } from "@scenurgy/contracts";
import { sample } from "../../shared/paint";
import { gallery, inset, plate } from "./fascia";
import type { Skin } from "./fascia";
import type { ImperialMesh } from "./mesh";
import { terraces } from "./terraces";

/** Longitudinal position in metres of the command tower and aerial.
 * About one fifth of the hull length lies aft of this station.
 */
const axis = -510;

/** The pylon and stern spine both have clipped rectangular cross sections.
 * Y, transverse half width, aft Z, forward Z and corner chamfer are metres.
 */
type Section = readonly [y: number, radius: number, rear: number, front: number, clip: number];

/** @param s - A horizontal section, with clip shorter than the half width
 * and half length. @returns Eight corresponding vertices starting aft.
 */
function perimeter([y, r, rear, front, c]: Section): Vec3[] {
  return [
    [-r + c, y, rear],
    [r - c, y, rear],
    [r, y, rear + c],
    [r, y, front - c],
    [r - c, y, front],
    [-r + c, y, front],
    [-r, y, front - c],
    [-r, y, rear + c],
  ];
}

/** Loft the load-bearing neck and the inclined aft spine. The broad flats
 * carry nested service channels while the bevels remain bright, unbroken
 * facets. Both roots penetrate their supporting decks so the pitch of the
 * roof cannot expose a gap at either edge.
 * @param m - Selected representation with the appropriate owner active.
 * @param seed - Local surface variation for recesses and conduit runs.
 * @param lower - Embedded foot in the 1,600 m reference drawing.
 * @param upper - Top cross-section in the same frame, above the foot.
 * @returns Nothing. Writes side panels and the closed top.
 */
function pylon(m: ImperialMesh, seed: number, lower: Section, upper: Section): void {
  const lo = perimeter(lower),
    hi = perimeter(upper);
  const apex: Vec3 = [0, upper[0], (upper[2] + upper[3]) / 2];
  for (const [i, a] of lo.entries()) {
    const j = (i + 1) % lo.length,
      b = lo[j],
      c = hi[j],
      d = hi[i];
    if (!b || !c || !d) throw new RangeError("Incomplete pylon section");
    const span = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const out: Vec3 = [(b[2] - a[2]) / span, 0, (a[0] - b[0]) / span];
    const wall: Skin = [a, b, c, d];
    const bevel = i % 2 !== 0;
    m.face(bevel ? "pearl" : "ash", out, ...wall);
    m.face("plate", [0, 1, 0], d, c, apex);
    if (bevel || m.level === 2) continue;
    if (m.refit) {
      m.refit.pylonCladding(m, wall, out, i);
      continue;
    }
    // Pair of full-height rails flanks a darker inset. The longer aft
    // service spine fits more crosspieces at the same 12 m interval.
    const recess = plate(m, "steel", out, inset(wall, 0.15, 0.06, 0.85, 0.94), 0.35);
    for (const u of [0.08, 0.85]) {
      plate(m, "plate", out, inset(wall, u, 0.02, u + 0.07, 0.98), 2.1, "slate");
    }
    const rows = Math.ceil((upper[0] - lower[0]) / 12);
    for (let k = 0; k < rows; k++) {
      const v = k / rows;
      // Reserve 16 shelves per face with four independent values apiece.
      // Shifting the ends independently interrupts the rails without changing
      // the taper of the underlying clipped section.
      const address = 64 * i + 4 * k;
      const left = 0.04 + 0.32 * sample(seed, address),
        right = 0.96 - 0.27 * sample(seed, address + 1);
      const shelf = inset(
        recess,
        left,
        v + 0.07 / rows,
        right,
        v + (0.32 + 0.52 * sample(seed, address + 2)) / rows,
      );
      // A sloping rack projects 3 m in close views. Distant views retain
      // its bright stripes with a single offset quad.
      if (m.level === 0) {
        const tone = sample(seed, address + 3);
        const panel = plate(m, tone < 0.5 ? "ash" : "slate", out, shelf, 1 + 2 * tone, "steel");
        plate(m, "pearl", out, inset(panel, 0.1, 0.45, 0.43 + 0.52 * tone, 0.84), 0.18);
      } else plate(m, "ash", out, shelf, 0.18);
    }
  }
}

/** Geodesic construction uses local unit vectors. The real triangular planes
 * meet without polar slivers, including the two points on the vertical axis.
 * @param a - First unit corner. @param b - Second non-antipodal unit corner.
 * @returns The normalized chord midpoint on the unit sphere.
 */
function midpoint(a: Vec3, b: Vec3): Vec3 {
  const x = a[0] + b[0],
    y = a[1] + b[1],
    z = a[2] + b[2];
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}

/** A fivefold polar icosahedron and short, flared support. The two sensor
 * housings share a shape but have distinct owners and opposite X offsets.
 * @param m - Target mesh. @param side - Port (-1) or starboard (+1).
 * @returns Nothing. Appends a sensor and its foot under that sensor's ID.
 */
function sensor(m: ImperialMesh, side: number): void {
  m.use(side < 0 ? "domePort" : "domeStarboard");
  // Centres stand at 75% of the 148 m half beam, leaving a clear margin
  // at the ends. A 35 m diameter gives the observed 1:8.5 ratio to the
  // command bar. The top pole is exactly 340.5 m above the ship origin.
  const x = side * 111,
    y = 323,
    radius = 17.5;
  const segments = m.level === 0 ? 12 : m.level === 1 ? 8 : 6;
  /** @param i - Circumferential index, including the wrapped endpoint.
   * @param r - Support radius in metres. @param h - Absolute elevation.
   * @returns The corresponding vertex of one horizontal support ring.
   */
  const ring = (i: number, r: number, h: number): Vec3 => {
    const theta = (2 * Math.PI * i) / segments;
    return [x + r * Math.cos(theta), h, axis + r * Math.sin(theta)];
  };
  if (m.refit && m.level !== 2) m.refit.domeCage(m, ring, segments);
  else
    for (let i = 0; i < segments; i++) {
      // Seat below the pitched wing at 291 m, narrow into a 22 m stem,
      // then meet the lower hemisphere at 315 m. The skirt remains visible
      // between the changing wing slope and the horizontal stem collar.
      const a = ring(i, 16, 291),
        b = ring(i + 1, 16, 291);
      const out: Vec3 = [a[0] - x, 0, a[2] - axis];
      const c = ring(i + 1, 11, 302),
        d = ring(i, 11, 302);
      m.face("ash", out, a, b, c, d);
      m.face(i % 3 === 0 ? "slate" : "plate", out, d, c, ring(i + 1, 11, 315), ring(i, 11, 315));
    }

  /** @param v - Unit direction. @returns The corresponding sphere point in metres. */
  const point = (v: Vec3): Vec3 => [x + radius * v[0], y + radius * v[1], axis + radius * v[2]];
  /** @param a - First unit direction. @param b - Second unit direction.
   * @param c - Final unit direction. @returns Nothing. Emits one flat facet.
   */
  function facet(a: Vec3, b: Vec3, c: Vec3): void {
    const outward: Vec3 = [a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]];
    const paint = outward[1] < -1 ? "ash" : outward[0] * side > 1 ? "plate" : "pearl";
    m.face(m.level === 0 ? "slate" : paint, outward, point(a), point(b), point(c));
    if (m.level !== 0) return;
    // Move corners 6% toward the face barycentre to expose a fine grey seam.
    // A 0.4% radial lift separates the finish from its backing without
    // exceeding the circumsphere, even on the horizontal pole facets.
    /** @param v - Unit corner. @returns The inset triangular cover corner. */
    const cover = (v: Vec3): Vec3 =>
      point([
        0.94 * v[0] + 0.0213 * outward[0],
        0.94 * v[1] + 0.0213 * outward[1],
        0.94 * v[2] + 0.0213 * outward[2],
      ]);
    m.face(paint, outward, cover(a), cover(b), cover(c));
  }
  /** @param a - First icosahedron vertex. @param b - Adjacent vertex.
   * @param c - Third corner. @returns Nothing. Splits one spherical face
   * into four equal-frequency triangles unless the far LOD is requested.
   */
  function patch(a: Vec3, b: Vec3, c: Vec3): void {
    if (m.level === 2) {
      facet(a, b, c);
      return;
    }
    const ab = midpoint(a, b),
      bc = midpoint(b, c),
      ca = midpoint(c, a);
    facet(a, ab, ca);
    facet(b, bc, ab);
    facet(c, ca, bc);
    facet(ab, bc, ca);
  }
  /** @param step - Azimuth measured in 36-degree half sectors.
   * @param pole - Sign of latitude, +1 above or -1 below the equator.
   * @returns One ring vertex. Equal pole, ring and diagonal chords require
   * y² = 1/5 and the squared horizontal radius to be 1-y² = 4/5.
   */
  function vertex(step: number, pole: number): Vec3 {
    const theta = (step * Math.PI) / 5;
    return [
      (2 * Math.cos(theta)) / Math.sqrt(5),
      pole / Math.sqrt(5),
      (2 * Math.sin(theta)) / Math.sqrt(5),
    ];
  }
  for (let k = 0; k < 10; k += 2) {
    // Alternate upper and lower rings by half a sector. Each sector has
    // one polar face at each end with two faces in the belt between them.
    const a = vertex(k, 1),
      b = vertex(k + 2, 1),
      c = vertex(k + 1, -1),
      d = vertex(k + 3, -1);
    patch([0, 1, 0], a, b);
    patch(a, b, c);
    patch(c, d, b);
    patch([0, -1, 0], c, d);
  }
}

/** Wing width station in metres: transverse offset, keel height, roof
 * height and half-depth along Z. Paired tapered edges produce the broad
 * shallow chevron seen from the bow. The last 16 m form a clipped tip.
 */
type Rib = readonly [x: number, low: number, high: number, depth: number];
const ribs: readonly Rib[] = [
  [0, 245, 311, 56],
  [17, 246, 309, 54],
  [72, 251, 303, 44],
  [132, 257, 295, 32],
  [148, 260, 293, 26],
];

/** Cross-section on one side of the bar's central transverse plane.
 * @param rib - Station dimensions, in reference metres.
 * @param side - Sign of X. @param end - Sign of Z relative to the bridge.
 * @returns Ordered vertices from the underside to the roof centreline.
 */
function profile([x, low, high, depth]: Rib, side: number, end: number): Vec3[] {
  /** @param y - Absolute elevation. @param r - Distance from the bar axis.
   * @returns A corner reflected into the requested quadrant.
   */
  const p = (y: number, r: number): Vec3 => [side * x, y, axis + end * r];
  // The first and last 5 m of height carry a bevel. The intervening
  // 3 m trim strips frame a gallery recessed 3 m from the outer skin.
  return [
    p(low, 0),
    p(low, depth - 9),
    p(low + 5, depth),
    p(low + 8, depth),
    p(low + 8, depth - 3),
    p(high - 8, depth - 3),
    p(high - 8, depth),
    p(high - 5, depth),
    p(high, depth - 9),
    p(high, 0),
  ];
}

/** Sweep the command bar in four quadrants. The station correspondence
 * gives the roof, both fasciae and undercroft one watertight outer contour.
 * @param m - Mesh for the requested level. @param seed - Ship variation.
 * @returns Nothing. Writes the central block and both wings.
 */
function bar(m: ImperialMesh, seed: number): void {
  for (const side of [-1, 1])
    for (const end of [-1, 1]) {
      for (const [i, start] of ribs.entries()) {
        const stop = ribs[i + 1];
        if (!stop) break;
        m.use(i === 0 ? "bridgeCore" : side < 0 ? "bridgePort" : "bridgeStarboard");
        const from = profile(start, side, end),
          to = profile(stop, side, end);
        const front: Vec3 = [0, 0, end];
        const tipX = side * stop[0];
        // Reserve 16 stations in each quadrant beyond the 192 terrace slots.
        const address = 192 + (side < 0 ? 32 : 0) + (end < 0 ? 16 : 0) + i;
        for (const [k, a] of from.entries()) {
          const b = to[k],
            c = to[k + 1],
            d = from[k + 1];
          if (!b || !c || !d) break;
          const skin: Skin = [a, b, c, d];
          const galleryWall = k === 4;
          if (galleryWall && m.refit && i === 0 && end === 1) {
            m.refit.bridgeSocket(m, seed, address, front, skin);
            continue;
          }
          // The two horizontal returns face each other inside the recess.
          // At all other strips Y or Z alone suffices to disambiguate winding.
          const out: Vec3 =
            k === 0 || k === 5 ? [0, -1, 0] : k === 3 || k === 8 ? [0, 1, 0] : front;
          m.face(
            galleryWall
              ? m.refit
                ? "dark"
                : "slate"
              : k === 1 || k === 7
                ? "pearl"
                : k === 0
                  ? "ash"
                  : "plate",
            out,
            ...skin,
          );
          if (galleryWall) {
            if (m.refit) m.refit.serviceBands(m, seed, address, front, skin, true);
            else gallery(m, seed, address, front, skin);
          }
          if ((k === 8 || k === 0) && m.level !== 2 && !m.refit) {
            // Four interleaved cover plates along each large rib interval.
            // Reserve the centre of the roof for the aerial and dome feet.
            for (let j = 0; j < 4; j++) {
              const key = address * 8 + j + (k === 0 ? 4 : 0);
              if (sample(seed, key) >= m.params.panelDensity / 100) continue;
              const pad = inset(skin, (j + 0.06) / 4, 0.09, (j + 0.94) / 4, 0.7);
              if (m.level === 0) plate(m, j % 2 === 0 ? "ash" : "plate", out, pad, 1.25, "steel");
              else plate(m, "ash", out, pad, 0.24);
            }
          }
          // The tip section is slightly concave at the lip returns. Project
          // their cap triangles onto a point on the gallery plane instead of
          // fanning across empty space. The returns have no area in that fan.
          if (i === ribs.length - 2) {
            const normal: Vec3 = [side, 0, 0];
            if (k === 3 || k === 5) continue;
            const t: Vec3 = [tipX, stop[1] + 8, axis];
            const u: Vec3 = [tipX, stop[2] - 8, axis];
            if (k < 3) m.face("ash", normal, b, c, t);
            else if (k > 5) m.face("ash", normal, b, c, u);
            else {
              m.face("plate", normal, b, c, u, t);
              // The two end cheeks each carry three ventilation slits.
              if (m.refit && m.level !== 2 && end === 1)
                for (const z of [-12, -5, 2]) {
                  const slot: Skin = [
                    [tipX, 270, axis + z],
                    [tipX, 270, axis + z + 2.3],
                    [tipX, 281, axis + z + 2.3],
                    [tipX, 281, axis + z],
                  ];
                  plate(m, "dark", normal, slot, 0.18);
                }
            }
          }
        }
      }
    }
}

/** Complete the projecting central viewport and mast. The horizontal array
 * has a real opening underneath and a comb of open cells in its crossbar.
 * @param m - Current writer in the common reference frame.
 * @returns Nothing. Appends the viewport backing, lenses and aerial.
 */
function fittings(m: ImperialMesh): void {
  // The historical World pin still has its original projecting light bank.
  // Models substitutes a real glazed room instead of stacking both over it.
  if (!m.refit) {
    m.use("bridgeCore");
    // A projecting 31 m block clears the deepest point of the swept fascia.
    // The dark 4.5 m slit sits in front of the block. Lens faces sit 15 cm
    // above that opaque backing and have distinct semantic hit ownership.
    m.block("ash", [0, 281, -454], [31, 18, 13]);
    m.block("dark", [0, 284, -447.2], [30, 4.5, 1.5]);
    m.block("pearl", [0, 287, -447.5], [32, 1.5, 3]);
    m.use("bridgeWindows");
    // More, smaller panes read as a distant command deck, not a glowing sign.
    const panes = m.level === 2 ? 5 : 11;
    const paneRadius = 1.3;
    const stride = 28 / panes;
    for (let i = 0; i < panes; i++) {
      // A fifth of each pitch is reserved for unlit mullions. The 28 m
      // opening leaves a metre of dark trim at either end of the block.
      const a = -14 + (i + 0.1) * stride,
        b = a + 0.8 * stride;
      m.face(
        "window",
        [0, 0, 1],
        [a, 284 - paneRadius, -446.3],
        [b, 284 - paneRadius, -446.3],
        [b, 284 + paneRadius, -446.3],
        [a, 284 + paneRadius, -446.3],
      );
    }
  }
  m.use("bridgeAerial");
  // Two 8 m posts set just under half a span apart carry the 100 m array,
  // about a third of the command bar width in the front reference.
  for (const sign of [-1, 1]) {
    m.block("ash", [sign * 23, 315, axis], [8, 22, 10]);
    m.block("plate", [sign * 23, 310, axis], [15, 6, 16]);
  }
  m.block("pearl", [0, 334, axis], [36, 4, 9]);
  if (m.level === 2) {
    m.block("slate", [0, 328, axis], [100, 9, 9]);
    return;
  }
  // Two rails separated by six metres leave sky visible between the posts.
  for (const y of [324, 332]) m.block("plate", [0, y, axis], [100, 2, 9]);
  const cells = m.level === 0 ? 16 : 8;
  // Keep the outer struts inside the rail ends, with one metre on each side.
  for (let i = 0; i <= cells; i++) m.block("ash", [-49 + (98 * i) / cells, 328, axis], [2, 6, 8]);
}

/** Draw the pitched superstructure and command tower. Coordinates in metres
 * use +Y up, +Z towards the bow and negative X to port. ImperialMesh applies
 * uniform scale once at upload. No parameter or per-job state is retained.
 * @param m - Owner-aware ship writer for LOD 0, 1 or 2.
 * @param seed - Prepared independent variation for facade and deck fittings.
 * @returns Nothing. All twelve owners emit visible surfaces at every level.
 */
export function bridge(m: ImperialMesh, seed: number): void {
  terraces(m, seed);
  // The aft buttress leans forward by 44 m over 116 m of rise, clearing
  // the engine transom. A 12 m chamfer leaves a broad central ladder rack.
  m.use("sternSpine");
  pylon(m, seed, [95, 49, -734, -575, 12], [211, 36, -690, -579, 12]);
  // The support narrows from 66 to 52 m. Its upper section intersects
  // the underside of the command block over the full central span.
  m.use("bridgeNeck");
  // Disjoint 512-site blocks separate the two eight-sided supports.
  pylon(m, seed ^ 512, [198, 33, -566, -454, 10], [253, 26, -555, -465, 8]);
  bar(m, seed);
  fittings(m);
  m.refit?.commandFittings(m);
  sensor(m, -1);
  sensor(m, 1);
}
