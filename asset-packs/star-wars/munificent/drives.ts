import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow, down } from "../cruiser/mesh";
import type { AddPart } from "./features";
import { bend, station } from "./profile";
import { sample, type Paint, type Skin } from "./skin";

/** Stable shaft ID, transverse centre (X,Y), nominal casing radius and aft Z.
 * The high centre drive sits *forward* in the slot between the two leaves.
 * Keeping its lip out of the row below preserves the stepped aft silhouette.
 * All lengths use the 1,000-unit drawing, with forward +Z and starboard +X.
 * Z and the 31–36 unit diameters follow the broadside reference. The aft view
 * supplies the approximate lateral separation and the low outboard pair.
 */
type Shaft = readonly [id: string, x: number, y: number, radius: number, lip: number];
const bank: readonly Shaft[] = [
  // Even the widest collar (17.5 * 1.075 = 18.8125) fits inside the slot's
  // 19-unit half-width. Never apply the wing span control to these axes.
  ["engines.upper", 0, 37, 17.5, -334],
  // The largest amber opening stops below the skirt at Y=14, so even a
  // strictly axial view sees five separate uninterrupted luminous discs.
  ["engines.portInner", -28, 0, 18, -388],
  ["engines.starboardInner", 28, 0, 18, -388],
  ["engines.portOuter", -76, -2, 15.5, -377],
  ["engines.starboardOuter", 76, -2, 15.5, -377],
];

/** The seven flanges in each broadside fit between the casing's two end
 * chamfers, at Z=-326 and -192. A 19-unit pitch leaves a dark 1.5-unit
 * joint between adjacent 17.5-unit panels. The taller clamps at both ends
 * and halfway along interrupt the silhouette. The alternating feed reaches
 * are artistic relief in the shadow under the manifold.
 */
const couplers = [-1, 1].flatMap((side) =>
  Array.from({ length: 7 }, (_, i) => ({
    id: "engines." + (side < 0 ? "port" : "starboard") + "Coupling" + String(i),
    side,
    z: -324 + 19 * i,
    x: i % 3 === 0 ? 105 : 102,
    reach: i % 2 ? 75 : 67,
    address: 47000 + 10 * i,
  })),
);

/**
 * @param add - Construction writer. Accepts absolute drawing coordinates and
 * derives the metre-space pose relative to the named parent.
 * @returns Nothing. Registers physical children before any render level exists.
 *
 * Structural origins lie inside the corresponding lofts at the middle of a
 * load-bearing section. For a coupling use the midpoint of the two X limits
 * and half its 17.5-unit length. The feed is inset a unit and 15 units long.
 * Drive origins lie on the shaft axes, halfway along each axial span (rounded
 * to the nearest drawing unit), except for the core at its liner shoulder.
 * The core stays addressable even when its emission is off. Fine cooling ribs
 * share a sleeve, so an angular tessellation change cannot rename a blade.
 * The sump and its lower shoe are separate plates with independently visible tips.
 */
export function driveParts(add: AddPart): void {
  const metal = ["steel", "carbon", "trench"] as const;
  const plating = ["ash", "dusk", "slate", "steel", "trench", "shell"] as const;
  add("engines.upright", "DrivePedestal", [0, 29, -237], metal);
  add("engines.manifold", "DriveManifold", [0, -22, -257], metal);
  add("engines.sump", "DriveSump", [0, -35, -273], plating);
  add("engines.sump.shoe", "KeelPlate", [0, -47, -253], plating);
  add("engines.bulkhead", "DriveBulkhead", [0, 12, -170], ["steel"]);
  for (const side of [-1, 1]) {
    add(
      side < 0 ? "engines.bulkhead.port" : "engines.bulkhead.starboard",
      "BulkheadSection",
      [side * 66, 25, -170],
      [...metal, "slate"],
    );
  }
  for (const { id, side, x, z, reach } of couplers) {
    // The feeds disappear before the flanges. Omitting both from a coarse
    // hit map prevents an observer from inferring them from the casing.
    add(id, "DriveCoupling", [(side * (94 + x)) / 2, 0, z + 8.75], [...metal, "ash", "slate"], 1);
    add(
      id + ".feed",
      "DriveFeed",
      [(side * (52 + reach)) / 2, -20.5, z + 8.5],
      ["trench", "slate"],
      0,
    );
  }
  for (const [id, x, y, , lip] of bank) {
    const nozzle = id + ".nozzle";
    add(id, "FrigateDrive", [x, y, lip + 43], ["steel", "slate", "trench"]);
    add(nozzle, "DriveNozzle", [x, y, lip + 13], [...metal, "slate"]);
    add(nozzle + ".core", "DriveEmitter", [x, y, lip + 3.8], ["ion", "core"]);
    add(nozzle + ".sleeve", "CoolingSleeve", [x, y, lip + 16], ["ash", "slate", "steel"], 0);
  }
}

/** Each station measures Z from the lip towards the bow. Travel reverses
 * inside the nozzle. Radii are fractions of the nominal casing radius.
 * The 61-unit axis buries the inboard sockets 14 units into the transom
 * (-388 + 61 = -327, against a face at -341). The same 0.82 radius as the
 * narrow barrel lets the roots disappear inside the manifold. The knuckle
 * and two grooves between
 * offsets 54 and 26 recreate the dark bands visible in the side elevation.
 * From 24 down to zero the narrower ribbed tube ends in a rolled metal rim.
 * The amber liner returns four units inward. Its 0.704 saddle frames the
 * white disc at 0.56, leaving a luminous border about a fifth of its radius.
 * Small radial steps are sculpted detail, not manufacturing tolerances.
 * A coarser profile skips intermediate stations and joins its surviving edges.
 */
type Ring = readonly [inset: number, radius: number, paint: Paint, lastLevel: number];
const turning: readonly Ring[] = [
  [54, 1.04, "trench", 2],
  [48, 1.075, "steel", 0],
  [44, 1.075, "slate", 1],
  [41, 0.97, "steel", 0],
  [38, 0.94, "trench", 1],
  [35, 0.94, "steel", 0],
  [32, 1.03, "slate", 1],
  [29, 1.03, "steel", 0],
  [26, 0.9, "trench", 2],
  [24, 0.86, "steel", 0],
  [7, 0.82, "carbon", 1],
  [6, 0.94, "slate", 0],
  [3, 0.94, "steel", 1],
  [0, 0.88, "slate", 2],
  [0, 0.77, "steel", 2],
  [1.5, 0.75, "trench", 1],
  [3.8, 0.704, "ion", 2],
  [4, 0.56, "ion", 2],
];

/** @param m - Whole engine bank.
 * @param shaft - One centreline, in ship drawing units.
 * @returns Nothing. Adds the concentric nozzle and its axial cooling ribs.
 */
function nozzle(m: Skin, shaft: Shaft): void {
  const [id, x, y, r, lip] = shaft;
  // A 24-gon leaves a radial chord error under 0.16 drawing units on an
  // 18-unit radius (r * (1 - cos(pi/n))). The 16- and 10-sided versions
  // trade a slightly squarer edge for successively smaller buffer pairs.
  const n = m.level === 0 ? 24 : m.level === 1 ? 16 : 10;
  const step = (2 * Math.PI) / n;
  const rays = Array.from(
    { length: n },
    (_, i) => [Math.cos(i * step), Math.sin(i * step)] as const,
  );

  /** @param radius - Current casing radius in drawing units.
   * @param distance - Positive axial distance forward from the aft lip.
   * @returns One closed ring, with corner zero repeated via modulo at use.
   */
  const circle = (radius: number, distance: number): Vec3[] =>
    rays.map(([u, v]) => [x + u * radius, y + v * radius, lip + distance]);
  let z = 61,
    radius = r * 0.82;
  let ring = circle(radius, z);
  const mouth = id + ".nozzle";
  // Emit complete rings. The drive, nozzle and emitter can then occupy
  // adjacent continuous ranges within each
  // paint batch, with no mesh allocation per owner or primitive.
  for (const [distance, scale, paint, last] of turning) {
    if (m.level > last) continue;
    // The throat ends just behind the 26-unit shoulder. The amber liner
    // and centre share the emitter owner, leaving the metal rim selectable.
    m.pick(paint === "ion" ? mouth + ".core" : distance >= 26 ? id : mouth);
    const next = r * scale;
    const outer = circle(next, distance);
    for (let i = 0; i < n; i++) {
      // Returning to index zero at the seam avoids relying on sin(2*pi)
      // to round to zero after the nonuniform beam transform.
      const j = (i + 1) % n;
      const a = ring[i],
        b = ring[j],
        c = outer[j],
        d = outer[i];
      if (!a || !b || !c || !d) throw new RangeError("Missing nozzle edge");
      // The meridian tangent in the radius/Z plane is (dr, dz).
      // Rotating it to (-dz, dr) points outward on the aft-going casing.
      // The angular midpoint maps its radial term onto the chord normal.
      // A flat annulus gets a purely axial reference, and the returning bore
      // gets a negative radial component without another winding branch.
      const mid = (i + 0.5) * step;
      const normal: Vec3 = [
        Math.cos(mid) * (z - distance),
        Math.sin(mid) * (z - distance),
        next - radius,
      ];
      // At middle range alternating facets on the long barrel suggest the
      // closely spaced cooling channels after their relief disappears.
      const flute = distance === 7 && i % 2 === 0;
      m.face(flute ? "steel" : paint, normal, a, b, c, d);
    }
    ring = outer;
    z = distance;
    radius = next;
  }
  // A true triangle fan avoids a degenerate strip at radius zero. The
  // centre bulges a single unit toward the lip to catch an oblique view.
  m.pick(mouth + ".core");
  for (const [i, point] of ring.entries()) {
    const end = ring[(i + 1) % n];
    if (!end) throw new RangeError("Missing emitter edge");
    m.face("core", aft, point, end, [x, y, lip + 3]);
  }
  if (m.level) return;
  m.pick(mouth + ".sleeve");
  // Twelve raised ribs straddle alternate barrel facets. The top edge
  // stands clear of the tube while its foot sinks into the casing. A
  // narrower forward end gives the sleeve the slight flare in broadside.
  for (let i = 0; i < n; i += 2) {
    const mid = (i + 0.5) * step,
      dx = Math.cos(mid),
      dy = Math.sin(mid);
    /** @param s - Signed tangential offset in shaft radii, about 1/14 per side.
     * @param radius - Radial distance in shaft radii (0.81 buried to 1.01 proud).
     * @param distance - Z offset from the lip, spanning the 5 to 27 band.
     * @returns A point in the local orthogonal basis (dx,dy),(-dy,dx).
     */
    const rib = (s: number, radius: number, distance: number): Vec3 => [
      x + r * (dx * radius - dy * s),
      y + r * (dy * radius + dx * s),
      lip + distance,
    ];
    const l = rib(-0.078, 0.95, 5),
      h = rib(0.078, 0.95, 5);
    const e = rib(-0.061, 1.01, 27),
      f = rib(0.061, 1.01, 27);
    m.face("slate", [dx, dy, 0], l, h, f, e);
    m.face("ash", aft, l, h, rib(0.078, 0.85, 5), rib(-0.078, 0.85, 5));
    m.face("steel", bow, e, f, rib(0.061, 0.86, 27), rib(-0.061, 0.86, 27));
    for (const s of [-1, 1]) {
      m.face(
        "steel",
        [-dy * s, dx * s, 0],
        s > 0 ? h : l,
        s > 0 ? f : e,
        rib(s * 0.061, 0.81, 27),
        rib(s * 0.078, 0.81, 5),
      );
    }
  }
}

/** One transverse frame in ship units. Its normalized half-section goes
 * from bottom centre, around the starboard edge, back to top centre.
 * The same sweep fits the wide shallow sump and the much boxier manifold.
 */
type Frame = readonly [z: number, width: number, bottom: number, top: number];
/** Half-width fraction, vertical fraction from the floor and paint for the
 * next edge. The terminal point has no outgoing edge. The two profiles are
 * artistic sections fitted to broadside and stern views, not measured radii.
 */
type Edge = readonly [breadth: number, elevation: number, paint: Paint];
// Leave roughly 85 percent of each deck flat. The short diagonal transitions
// remove the square corners while keeping most of the flank vertical for
// the rectangular coupling seats between 13 and 84 percent of its height.
const casing: readonly Edge[] = [
  [0, 0, "steel"],
  [0.85, 0, "trench"],
  [1, 0.13, "carbon"],
  [1, 0.84, "trench"],
  [0.86, 1, "steel"],
  [0, 1, "steel"],
];
// The lower curve rises slowly over the inner two thirds of the beam, then
// turns sharply into a narrow vertical skirt. The skirt retains nine percent
// of the local depth even at the tips, avoiding a zero-area trailing edge.
const pan: readonly Edge[] = [
  [0, 0, "ash"],
  [0.34, 0.035, "dusk"],
  [0.68, 0.18, "ash"],
  [0.9, 0.53, "dusk"],
  [1, 0.91, "slate"],
  [1, 1, "steel"],
  [0, 1, "steel"],
];

/** @param m - Engine assembly. @param frames - Aft to bow, in strictly increasing Z.
 * @param section - Convex transverse outline with edge finishes.
 * @returns Nothing. Joins adjacent sections and closes only the two exposed ends.
 */
function sweep(m: Skin, frames: readonly Frame[], section: readonly Edge[]): void {
  const [first, ...rest] = section;
  if (!first) throw new RangeError("Empty engine section");
  for (const s of [-1, 1]) {
    let previous = first;
    for (const edge of rest) {
      const [u, v, paint] = previous,
        [p, q] = edge;
      // In XY a quarter turn of the edge gives an exterior vector. Its
      // length does not matter since the writer uses it to choose winding.
      const exterior: Vec3 = [s * (q - v), u - p, 0];
      let a: Vec3 | undefined, b: Vec3 | undefined;
      for (const [i, [z, w, low, high]] of frames.entries()) {
        // A frame maps the unit square to the local half-width and depth.
        // Mirroring before submission leaves a single shared X=0 seam.
        const l: Vec3 = [s * u * w, low + (high - low) * v, z];
        const h: Vec3 = [s * p * w, low + (high - low) * q, z];
        if (a && b) m.face(paint, exterior, a, b, h, l);
        // Both contours are convex and their midpoint is strictly inside.
        // One triangle per boundary edge closes each exposed end. Adding a
        // fan on internal stations would create false occluders for picking.
        if (i === 0 || i === frames.length - 1)
          m.face("trench", i === 0 ? aft : bow, l, h, [0, (low + high) / 2, z]);
        a = l;
        b = h;
      }
      previous = edge;
    }
  }
}

/** @param m - Engine assembly. @param seed - Prepared detail key.
 * @returns Nothing. Adds the keel's two separate, overlapping blade tips.
 * The lower blade starts further forward and carries the ventral fin.
 */
function sump(m: Skin, seed: number): void {
  // The broadside gives the two exposed blades separate aft stops, -398
  // and -369. The upper lip runs almost level at -24 to -26, clearing even
  // the lowest outer collar (-2 - 15.5*1.075, about -18.7). The 31→100→33
  // half-width sweep fans out under the engines and meets the narrow waist.
  const plates: readonly Frame[] = [
    [-398, 31, -27, -24],
    [-366, 71, -34, -24.5],
    [-310, 96, -42, -25],
    [-273, 100, -48, -26],
    [-221, 80, -48, -26],
    [-180, 58, -47, -26],
    [-155, 33, -43, -26],
  ];
  // A two-unit lower edge grows to an 18-unit section beneath the fin.
  // Its top at -38 overlaps the upper plate's -48 floor by ten units
  // near the root. Further aft the blades separate, as seen in profile.
  const shoe: readonly Frame[] = [
    [-369, 18, -41, -39],
    [-320, 41, -48, -39],
    [-270, 63, -56, -38],
    [-181, 43, -56, -37],
    [-156, 30, -53, -36],
  ];
  // The leading and trailing edges stay at the same stations even when
  // the intermediate arcs collapse to a few flat facets at fleet scale.
  const shape = m.level === 2 ? pan.filter((_, i) => i !== 1 && i !== 3) : pan;
  m.pick("engines.sump");
  sweep(m, plates, shape);
  m.pick("engines.sump.shoe");
  sweep(m, shoe, shape);
  if (m.level === 2) return;

  for (const frames of [plates, shoe]) {
    m.pick(frames === plates ? "engines.sump" : "engines.sump.shoe");
    for (const [i, f] of frames.entries()) {
      const g = frames[i + 1];
      if (!g) continue;
      for (const s of [-1, 1]) {
        /** @param row - Axial frame, either end of the current bay.
         * @param t - Normalized half-width. @param v - Fraction of local depth.
         * @returns The same corner used by sweep, so seams follow both taper
         * and rocker. The first four courses cover only the curved underside.
         */
        const corner = (row: Frame, t: number, v: number): Vec3 => [
          s * row[1] * t,
          row[2] + v * (row[3] - row[2]),
          row[0],
        ];
        for (let j = 1; j < 5; j++) {
          const start = pan[j - 1],
            end = pan[j];
          if (!start || !end) throw new RangeError("Missing pan edge");
          const a = corner(f, start[0], start[1]),
            b = corner(f, end[0], end[1]),
            c = corner(g, end[0], end[1]),
            d = corner(g, start[0], start[1]);
          /** @param u - Fraction along the section edge. @param v - Fraction along Z.
           * @param drop - Positive relief below the actual mesh in drawing units.
           * @returns A point on ABC or ACD offset toward the ventral camera.
           * The common diagonal runs from (0,0) to (1,1). For u>=v the
           * weights are (1-u,u-v,v,0), otherwise (1-v,0,u,v-u). The minimum
           * and maximum recover both cases and agree along the shared edge.
           * A bilinear interpolation would hover over a twisted triangle pair.
           */
          const at = (u: number, v: number, drop: number): Vec3 => {
            const k = Math.min(u, v),
              l = 1 - Math.max(u, v);
            /** @param axis - X, Y or Z tuple index.
             * @returns Weighted scalar coordinate on the supporting triangle.
             */
            const coord = (axis: 0 | 1 | 2) =>
              a[axis] * l + b[axis] * (u - k) + c[axis] * k + d[axis] * (v - k);
            return [coord(0), coord(1) - drop, coord(2)];
          };
          // Seams occupy 2.6 percent of the bay length and four percent of
          // its width. Their 0.18 and 0.21 drops separate overlapping metal
          // strips. The cross seam is the last one wide enough for LOD1.
          m.face(
            "steel",
            down,
            at(0, 0, 0.18),
            at(1, 0, 0.18),
            at(1, 0.026, 0.18),
            at(0, 0.026, 0.18),
          );
          if (m.level) continue;
          m.face(
            "slate",
            down,
            at(0, 0, 0.21),
            at(0.04, 0, 0.21),
            at(0.04, 1, 0.21),
            at(0, 1, 0.21),
          );
          // Ten sites per bay and a hundred per blade keep changes local.
          // The independent tint address (+300) balances pale and dark
          // repairs. Each patch leaves about a tenth of the width clear
          // at each side and ends before the longitudinal midpoint.
          const site = 46000 + (frames === shoe ? 100 : 0) + 10 * i + j;
          if (sample(seed, site) >= m.params.panelDensity / 100) continue;
          const paint = sample(seed, site + 300) < 0.5 ? "ash" : "shell";
          m.face(
            paint,
            down,
            at(0.12, 0.09, 0.3),
            at(0.89, 0.09, 0.3),
            at(0.89, 0.46, 0.3),
            at(0.12, 0.46, 0.3),
          );
        }
      }
    }
  }
}

/** @param m - Engine assembly. Fill the arched opening facing the waist.
 * @returns Nothing. The end panel meets the hood halfway through its lining.
 */
function bulkhead(m: Skin): void {
  // Match the hood's quarter-ellipse sampling at this station. The bottom
  // of the lining is three units inside the mould. Sharing its midpoint
  // seat (-1.5) buries the edge in every representation without protruding.
  const n = m.level === 0 ? 18 : m.level === 1 ? 10 : 6;
  const row = station(-170);
  // This sill runs under the low outer corners where the arched wall
  // extends past the chamfered block. It also ties both sides to the spine.
  m.pick("engines.bulkhead");
  m.box("steel", [-109.5, 10.5, -172.6], [109.5, 13.5, -169]);
  for (const s of [-1, 1]) {
    m.pick(s < 0 ? "engines.bulkhead.port" : "engines.bulkhead.starboard");
    /** @param i - Angular sample from zero at the slit to n at the lip.
     * @returns Shared point inside the hood at the front partition.
     */
    const arch = (i: number): Vec3 => bend(row, i / n, s, -1.5);
    for (let i = 0; i < n; i++) {
      const a = arch(i),
        b = arch(i + 1);
      m.face(i % 3 ? "trench" : "steel", bow, a, b, [b[0], 11, -170], [a[0], 11, -170]);
      // A view through the central slot can see the back of this partition.
      // Give it a dark lining 1.8 units behind the surface. The sill extends
      // beyond both faces in Z and rises above their lower Y=11 edges.
      m.face(
        "carbon",
        aft,
        [a[0], a[1], -171.8],
        [b[0], b[1], -171.8],
        [b[0], 11, -171.8],
        [a[0], 11, -171.8],
      );
      if (m.level === 2) continue;
      // Even angular spacing naturally crowds the ribs near the low outer
      // corners. A rib spans at most 92 percent of that interval or 2.4
      // units, whichever comes first. Its 3.4-unit setback clears the steep
      // downsweep over the 0.8-unit forward projection. At middle distance
      // the rib reduces to a single outward facet half a unit off the wall.
      const w = Math.min(1.2, Math.abs(a[0] - b[0]) * 0.46);
      if (!m.level) m.box("slate", [a[0] - w, 12, -171], [a[0] + w, a[1] - 3.4, -169.2]);
      else
        m.face(
          "slate",
          bow,
          [a[0] - w, 12, -169.5],
          [a[0] + w, 12, -169.5],
          [a[0] + w, a[1] - 3.4, -169.5],
          [a[0] - w, a[1] - 3.4, -169.5],
        );
    }
  }
}

/** @param m - Engine assembly. @param seed - Prepared detail key.
 * @returns Nothing. Adds the band of armoured couplings below the curved hood.
 */
function couplings(m: Skin, seed: number): void {
  if (m.level === 2) return;
  for (const { id, side: s, x, z, reach, address } of couplers) {
    m.pick(id);
    // Start each flange at 94, six units inside the 100-unit casing.
    // The top stops at the lip's Y=14 and the lower edge clears the
    // distribution blocks, which overlap it in height by only half a unit.
    const a = s * 94,
      b = s * x;
    m.box("steel", [Math.min(a, b), -13.5, z], [Math.max(a, b), 14, z + 17.5]);
    /** @param paint - Local finish. @param r - Relief beyond the coupling in X.
     * @param lo - Lower Y. @param hi - Upper Y. @param u - Aft offset from panel start.
     * @param v - Forward offset. All measurements are in drawing units.
     * @returns Nothing. Adds one flush, outward-facing detail to this coupling.
     */
    const plate = (paint: Paint, r: number, lo: number, hi: number, u: number, v: number) => {
      const q = s * (x + r);
      m.face(paint, [s, 0, 0], [q, lo, z + u], [q, hi, z + u], [q, hi, z + v], [q, lo, z + v]);
    };
    // Leave 1.1-unit margins inside the 17.5-unit bay. Stack the recess,
    // rail, louvres and fasteners at increasing offsets from 0.2 to 0.52
    // so close views preserve their order under float32 quantisation.
    plate("carbon", 0.2, -12, 12, 1.1, 16.4);
    plate("slate", 0.3, -13, 13, 2, 4.2);
    if (m.level === 1) continue;
    // Six 2.8-unit slats separated by 0.9-unit gaps fit the 24-unit recess.
    // The thinner secondary crease and end studs stay inside each slat.
    for (let j = 0; j < 6; j++) {
      const h = -11 + 3.7 * j;
      plate(j % 2 ? "trench" : "steel", 0.35, h, h + 2.8, 5, 15.5);
      plate("slate", 0.45, h + 0.8, h + 1.4, 6.1, 14.4);
      const site = address + j;
      if (sample(seed, site) >= m.params.panelDensity / 100) continue;
      plate("ash", 0.52, h, h + 2.2, 6.2, 7.6);
      plate("steel", 0.52, h, h + 2.2, 12.2, 13.7);
    }
    // Each flange terminates at a darker distribution block above the
    // sump. Its 52-unit inboard edge overlaps the manifold near midships.
    // Three one-unit bands at 2.9-unit pitch centre on the feed at Y=-20.5.
    m.pick(id + ".feed");
    const inner = s * 52,
      outer = s * reach;
    m.box("trench", [Math.min(inner, outer), -28, z + 1], [Math.max(inner, outer), -13, z + 16]);
    for (const dy of [-23.4, -20.5, -17.6]) {
      const q = outer + s * 0.19;
      m.face(
        "slate",
        [s, 0, 0],
        [q, dy, z + 2],
        [q, dy + 1, z + 2],
        [q, dy + 1, z + 15],
        [q, dy, z + 15],
      );
    }
  }
}

/** @param m - Whole engine assembly. @param seed - Address key from the sealed recipe.
 * @returns Nothing. Fabricates the aft machinery without duplicating the hood.
 * All shaft centres, the blade tips and fin contacts survive every LOD. No
 * surface depends on engine brightness, so powering down only changes paint.
 */
export function drives(m: Skin, seed: number): void {
  // The deep belt in the side reference runs from the nozzle sockets at
  // -341 to the waist at -165. Its central 33-unit section roughly matches
  // the casing diameters. Flat sides carry the flanges, clipped ends keep
  // the manifold under the hood as that hood narrows at the forward rim.
  sweep(
    m,
    [
      [-341, 96, -16, 17],
      [-326, 100, -16, 17],
      [-192, 100, -16, 17],
      [-172, 96, -11, 15],
      [-165, 74, -9, 12],
    ],
    casing,
  );
  // Upright between the two leaves. The upper shaft beds into its aft
  // shoulder and the fixed foot of the dorsal fin overlaps its narrow roof.
  // The 18-unit half-width leaves a one-unit reveal at the slot. Height
  // falls from 53 at the shaft to 33 at the waist to clear the crown.
  m.pick("engines.upright");
  sweep(
    m,
    [
      [-284, 18, 9, 53],
      [-265, 18, 8, 52],
      [-194, 18, 8, 46],
      [-166, 19, 8, 33],
    ],
    casing,
  );
  // A 26-unit saddle supports the exposed high drive from below. The box
  // starts in the deck (Y=13) and enters the lower half of the shaft at 29.
  m.box("trench", [-13, 13, -314], [13, 29, -268]);
  // The lower block bridges the manifold and sump. A 23-unit tail widens
  // to 55 beneath the feeds and narrows to 33 at the waist, leaving the
  // negative space visible between the drive bank and the two blade tips.
  m.pick("engines.manifold");
  sweep(
    m,
    [
      [-352, 23, -31, -10],
      [-310, 55, -32, -10],
      [-219, 54, -34, -10],
      [-159, 33, -35, -6],
    ],
    casing,
  );
  bulkhead(m);
  sump(m, seed);
  couplings(m, seed);
  for (const shaft of bank) nozzle(m, shaft);
}
