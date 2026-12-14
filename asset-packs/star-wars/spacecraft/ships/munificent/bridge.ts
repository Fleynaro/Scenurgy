import type { Vec3 } from "@scenurgy/contracts";
import { down, up } from "../cruiser/mesh";
import type { Deck } from "../cruiser/mesh";
import { sample } from "./skin";
import type { Paint, Skin } from "./skin";
import type { AddPart } from "./features";

/** Four corners in lower-left, lower-right, upper-right, upper-left order
 * as measured along a deck edge. Both long sides use the same subdivision. */
type Wall = readonly [Vec3, Vec3, Vec3, Vec3];

/** The upper deck of a course, the finish of its wall and optional glazing.
 * A course can flare or taper, so the glass follows the wall's true rake. */
type Course = readonly [
  top: Deck,
  finish: Paint,
  panes?: "aux" | "lower" | "middle" | "upper" | "visor",
];

// Dimensions are in a right-handed ship frame. X is starboard, Y is up,
// Z increases from the stern towards the bow. Read the long profile against
// a 1,000-unit waterline, dividing measured offsets from the drawing origin
// by 1.136 pixels per unit. For example the tallest tip, about 161 pixels
// above the axis, sets Y = 142. Widths and slopes use the oblique and top
// views for proportion. Small seams and relief are authored for readability.
//
// Three long banks are separated by two solid machinery bays. Their
// endpoints are Z stations in the drawing. All fit on the common vertical
// wall X = ±20 between the aft and forward bevels of the upper corridor.
const banks = [
  [109, 220],
  [231, 264],
  [271, 287],
] as const;
const sides = [
  [-1, "port"],
  [1, "starboard"],
] as const;

// The opening between the forward leaves first widens and then contracts.
// The fourth span (i = 3, Z = 122) has 49 units of reach on each side,
// safely inside the 63-unit throat. Reduce by 2.7 at each step towards
// either end. The 23-unit pitch leaves five units of air between roots.
const galleries = Array.from({ length: 8 }, (_, i) => ({
  z: 53 + i * 23,
  w: 49 - Math.abs(i - 3) * 2.7,
  // Rise three units per station, then stop at the first row of lights.
  y: Math.min(58, 46 + 3 * i),
  // The aft rake increases smoothly towards the bow, from 7 to 12.6.
  sweep: 7 + 0.8 * i,
}));

// At four-unit pitch the central raceway is flanked by three pairs of
// smaller runs. The outermost pair and centre survive at intermediate
// distance, so each of the three keeps the same offset and ID at both LODs.
const rails = [-12, -8, -4, 0, 4, 8, 12] as const;
// Nine covers at 12-unit intervals fit the flat roof from Z = 114 to 221,
// clear of the ramp behind them and the auxiliary tower beginning at 223.
const hatches = Array.from({ length: 9 }, (_, i) => 114 + 12 * i);

// A projecting lip 48 units across is the widest part of the visor. Pull the
// upper edge in five units on either side and back six at the nose to reproduce
// the green glass's taper. The broadest edge remains inside the shell gap.
const sill: Deck = [98, 24, 306, 384, 14],
  lintel: Deck = [107, 19, 308, 378, 11];

/**
 * @param deck - Elevation, half-beam, aft and forward stations, bow radius.
 * @returns Horizontal contour from the stern around the starboard side.
 * The head has nearly square shoulders aft and a rounded forward visor. Two
 * chords of a quarter-circle take each front corner through 45 and 90 degrees.
 * Corresponding edges at any two heights stay parallel, keeping each wall flat
 * even when the head changes width, corner radius and overhang together.
 */
function contour([y, w, a, f, r]: Deck): Vec3[] {
  // Limit the aft chamfer to four units to leave room for the bundle of
  // ducts on the inclined shoulder. The diagonal point on a circle of
  // radius r has both offsets r / sqrt(2) from its centre, so subtract
  // r * (1 - 1 / sqrt(2)) from each extreme to locate the intermediate cut.
  const shoulder = Math.min(4, r),
    inset = r * (1 - Math.SQRT1_2);
  const half: Vec3[] = [
    [w - shoulder, y, a],
    [w, y, a + shoulder],
    [w, y, f - r],
    [w - inset, y, f - inset],
    [w - r, y, f],
  ];
  return [
    ...half,
    ...half
      .slice()
      .reverse()
      .map(([x, h, z]): Vec3 => [-x, h, z]),
  ];
}

/**
 * @param wall - Convex support whose opposite deck edges are parallel.
 * @returns Width at the sill, horizontal exterior direction and the shared
 * map for a glass vertex or semantic datum. An edge of length zero would
 * be a malformed wall. All terminal flats have positive width because the
 * corner radius stays strictly smaller than each half-beam.
 */
function paneSurface([a, b, c, d]: Wall) {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    length = Math.hypot(dx, dz);
  // Rotate the sill in XZ by a quarter turn and divide by its length.
  // A fixed 0.17-unit lift then clears the frame equally on straight walls
  // and at corners. This small relief keeps the glass ahead of its frame
  // on an optical ray without projecting across the neighbouring mullion.
  const out: Vec3 = [dz / length, 0, -dx / length];
  /** @param u - Fraction along each deck. @param v - Fraction up the wall.
   * @returns A point interpolated along both rows first, then along the
   * ruling between those two points. An equal fraction on rows of different
   * lengths produces exactly the taper visible on the rounded bow. */
  const point = (u: number, v: number): Vec3 => [
    (a[0] + dx * u) * (1 - v) + (d[0] + (c[0] - d[0]) * u) * v + out[0] * 0.17,
    a[1] + (d[1] - a[1]) * v,
    (a[2] + dz * u) * (1 - v) + (d[2] + (c[2] - d[2]) * u) * v + out[2] * 0.17,
  ];
  return { length, out, point };
}

/**
 * @param m - Command assembly writer. @param wall - Planar support.
 * @param owner - Window bank or panorama frame, including its parent path.
 * @param facet - Foremost contour edge. Only needed for individual visor panes.
 * @param light - Side portholes or the tall green observation panes.
 * @param rows - Number of luminous strips one above another at close range.
 * @param key - Fixed bay address for repeatable groups of unlit side windows.
 * Divide in physical units so the curved corners carry fewer panes than a
 * broadside. At distance join several columns and fuse the smaller rows,
 * keeping the characteristic warm and cool areas separated by dark frames.
 */
function glazing(
  m: Skin,
  wall: Wall,
  light: "window" | "mint",
  rows: number,
  key: number,
  owner: string,
  facet = 0,
): void {
  m.pick(owner);
  const { length, out, point } = paneSurface(wall);
  const count = columns(length, m.level),
    bands = m.level === 0 ? rows : m.level === 1 ? Math.ceil(rows / 2) : 1;
  // The front mullion is 13% of the pane pitch, half the width of a side
  // post. Side windows leave just over half their deck height clear. Merge
  // these into a thinner luminous line in the fleet view to avoid brightening
  // the whole corridor when the four rows become a single row.
  for (let i = 0; i < count; i++) {
    const visor = light === "mint",
      joint = visor ? 0.065 : 0.13,
      left = (i + joint) / count,
      right = (i + 1 - joint) / count;
    // At inspection range each of the wide green panes has a stable hit
    // identity. Coarse cells span multiple panes and belong to their frame.
    if (visor && !m.level) m.pick(paneId(facet, i));
    for (let j = 0; j < bands; j++) {
      // Approximately one in six side windows is dark. Give even a dark
      // cell its own lens finish instead of leaking a hit to the wall.
      // Eight addresses per column keep all four row indices disjoint.
      const dark = !visor && !m.level && sample(key, i * 8 + j) < 0.17;
      const margin = visor ? 0.063 : m.level === 2 ? 0.36 : 0.24,
        bottom = (j + margin) / bands,
        top = (j + 1 - margin) / bands;
      m.face(
        dark ? "glass" : light,
        out,
        point(left, bottom),
        point(right, bottom),
        point(right, top),
        point(left, top),
      );
    }
  }
}

/**
 * @param m - Bridge owner. @param base - First horizontal cut in drawing units.
 * @param owner - Fallback for structural walls between the named window banks.
 * @param courses - In ascending order, also describing the outer wall finish.
 * @param roof - Visible cap. @param underside - Include a floor where the
 * projecting head or sloping neck is open to a view from below.
 * Adjacent courses share a ring, including each narrow shadow line. Internal
 * floors would only increase transfer sizes and create coincident surfaces.
 */
function stack(
  m: Skin,
  owner: string,
  base: Deck,
  courses: readonly Course[],
  roof: Paint,
  underside = false,
): void {
  const first = contour(base);
  let lower = first;
  for (const [deck, paint, panes] of courses) {
    const upper = contour(deck);
    for (const [i, a] of lower.entries()) {
      const j = (i + 1) % lower.length,
        b = lower[j],
        c = upper[j],
        d = upper[i];
      // Unequal rings would break both the join and its correspondence
      // with the window banks. A malformed drawing must fail as a unit.
      if (!b || !c || !d) throw new RangeError("Incomplete command deck");
      // The contour turns from +X to +Z on the starboard quarter.
      // Rotate the edge clockwise in the XZ plane to obtain the outward
      // hemisphere. The writer computes the actual tilted normal in metres.
      m.pick(panes === "visor" ? "bridge.head.visor" : owner);
      m.face(paint, [b[2] - a[2], 0, a[0] - b[0]], a, b, c, d);
      // The long walls on either side carry warm windows. Only the forward
      // five facets wrap mint glass around the nose. The rear is solid where
      // the sloping support and the cable risers join the observation deck.
      if (panes && i >= 1 && i <= 7) {
        const region = i === 1 ? "starboard" : i === 7 ? "port" : "front",
          visor = panes === "visor" && region === "front",
          bank = visor ? "bridge.head.visor" : bankId(panes, region);
        // Ten edges per contour give the next course an independent set
        // of addresses even when the shape of one row is simplified.
        glazing(
          m,
          [a, b, c, d],
          visor ? "mint" : "window",
          visor ? 1 : 2,
          deck[0] * 10 + i,
          bank,
          i,
        );
      }
    }
    lower = upper;
  }
  /** @param ring - Perimeter of a convex deck. @param finish - Exposed coating.
   * @param axis - Up on the crown or down on the underside. */
  const cap = (ring: readonly Vec3[], finish: Paint, axis: Vec3) => {
    // All corners are convex. Using one of them as a fan origin takes eight
    // triangles and preserves the same ten real perimeter edges as the wall.
    const origin = ring[0];
    if (!origin) throw new RangeError("Missing command deck cap");
    for (let i = 2; i < ring.length; i++) {
      const a = ring[i - 1],
        b = ring[i];
      if (!a || !b) throw new RangeError("Missing command deck vertex");
      m.face(finish, axis, origin, a, b);
    }
  };
  m.pick(owner);
  cap(lower, roof, up);
  if (underside) cap(first, "trench", down);
}

// These six cuts, including the base, trace the reference centre strip
// from the rear deck at Y = 40 to its long Y = 70 roof. The first two
// advances (42, 33) form the gentle ramp and the 41-unit run up to Y = 67
// steepens it. End with a five-unit bevel and two-unit overhanging lip.
const spineCourses: readonly Course[] = [
  [[40, 23, -13, 298, 5], "steel"],
  [[48, 22, 29, 300, 5], "trench"],
  [[54, 20, 62, 301, 5], "slate"],
  [[67, 20, 103, 301, 5], "carbon"],
  [[70, 22, 108, 300, 6], "steel"],
];

/**
 * @param m - Command assembly. @param seed - Prepared surface key.
 * The long dark deck occupies only the middle of the slot between the two
 * armoured leaves. Its foot is buried one unit in the hull's Y = 28 roof.
 * Advancing just the aft edge on each course forms a climb out of the waist.
 */
function spine(m: Skin, seed: number): void {
  stack(m, "bridge", [27, 18, -15, 288, 5], spineCourses, "slate");
  for (const [s, side] of sides) {
    // At Y = 67 the aft bevel ends at Z = 107. Stop the window banks
    // forward of this boundary and leave a solid pier under the upper block.
    // Four rows fill the 13-unit wall, with 0.7 reserved below the bottom
    // bank and 0.5 under the eave. Reverse Z on port to flip the outward
    // pane offset as well as the winding of each small face.
    for (const [start, end] of banks) {
      const a = s === 1 ? start : end,
        b = s === 1 ? end : start,
        x = s * 20;
      glazing(
        m,
        [
          [x, 54.7, a],
          [x, 54.7, b],
          [x, 66.5, b],
          [x, 66.5, a],
        ],
        "window",
        4,
        seed ^ start,
        "bridge." + side + "Bank" + String(start),
      );
    }
    if (m.level === 2) continue;
    m.pick("bridge." + side + "Frame");
    const x = s * 20;
    // Half-depths increase from 1.25 at the top coping to 1.4 at the
    // uprights. Lap joints then show a reveal instead of fighting for depth.
    m.box("steel", [x - 1.3, 51.3, 103], [x + 1.3, 54.5, 286]);
    m.box("trench", [x - 1.25, 69.5, 113], [x + 1.25, 71, 227]);
    // Larger compartments have a metal upright and a small projecting lip.
    // The blank piers above are wider, giving the forward deck a clear break.
    for (const z of [108, 222, 265, 288])
      m.box("steel", [x - 1.4, 54.4, z], [x + 1.4, 67.8, z + 2.2]);
  }

  // The squat auxiliary tower interrupts the roofline well aft of the high
  // bridge. Its clipped front is partly buried in the sloping bridge neck.
  // The outline breaks at 74, 80 and 83, giving the block a five-unit
  // tapered foot, six of glass and three of solid roof under the aerials.
  stack(
    m,
    "bridge.aux",
    [69, 18, 223, 265, 5],
    [
      [[74, 15, 228, 262, 5], "steel"],
      [[80, 14, 231, 257, 4], "trench", "aux"],
      [[83, 12, 234, 254, 4], "slate"],
    ],
    "steel",
  );
}

/**
 * @param m - Command assembly. @param seed - Independent panel key.
 * Short port and starboard galleries fan out under the shell edges. Each
 * tapers and sweeps aft as it runs outwards. The gaps between them expose
 * the hull roof, which is especially visible from above and astern.
 */
function terraces(m: Skin, seed: number): void {
  for (const [i, { z, w, y, sweep }] of galleries.entries()) {
    for (const [s, side] of sides) {
      m.pick("bridge." + side + "Terrace" + String(i + 1));
      // Start 3 units inside the vertical wall. Lower the end by three
      // and reduce the 18-unit root chord to 14 at the outer tip. A
      // seven-unit vertical drop preserves the same chord on the underside.
      const inside = s * 17,
        edge = s * w;
      const a: Vec3 = [inside, y, z - 9],
        b: Vec3 = [edge, y - 3, z - sweep - 7],
        c: Vec3 = [edge, y - 3, z - sweep + 7],
        d: Vec3 = [inside, y, z + 9];
      /** @param p - A top corner. @returns Its projection onto the lower flange. */
      const foot = ([x, h, f]: Vec3): Vec3 => [x, h - 7, f];
      // The inside flange is fully hidden in the spine, including at the
      // narrowest upper course. Keep a bottom face for views through the slot.
      m.face(i % 3 === 1 ? "steel" : "slate", up, a, b, c, d);
      m.face("trench", down, foot(a), foot(b), foot(c), foot(d));
      m.face("trench", [s, 0, 0], b, c, foot(c), foot(b));
      m.face("steel", [0, 0, -1], a, b, foot(b), foot(a));
      m.face("steel", [0, 0, 1], c, d, foot(d), foot(c));
      if (m.level === 2) continue;
      // Interpolate the same sweep as the parent top. Inboard ends start
      // beyond the spine's widest lip so the embossed strips remain visible.
      /** @param u - Fraction towards the shell. @param v - Across the flange,
       * from -1 to 1. @param lift - Clearance above the tilted plane.
       * @returns A position on the upper swept trapezoid. */
      const on = (u: number, v: number, lift: number): Vec3 => [
        inside + (edge - inside) * u,
        y - 3 * u + lift,
        z - sweep * u + v * (9 - 2 * u),
      ];
      // The inset starts a quarter of the way along and ends short of
      // the outer tenth. Keep one third of the chord for the flanges.
      // When enabled, five worn slats fill 0.57 of the span. Lift these
      // 0.17 units above the 0.22-unit dark plate to separate their faces.
      m.face(
        "trench",
        up,
        on(0.25, -0.66, 0.22),
        on(0.91, -0.66, 0.22),
        on(0.91, 0.6, 0.22),
        on(0.25, 0.6, 0.22),
      );
      // A keyed threshold selects paired panels independently of the
      // 5200-series access hatches, even if one row changes length.
      if (m.level || sample(seed, 5100 + i) * 100 >= m.params.panelDensity) continue;
      for (let j = 0; j < 5; j++) {
        const u = 0.29 + 0.12 * j;
        m.face(
          (i + j) % 4 ? "steel" : "ash",
          up,
          on(u, -0.57, 0.39),
          on(u + 0.09, -0.57, 0.39),
          on(u + 0.09, 0.53, 0.39),
          on(u, 0.53, 0.39),
        );
      }
    }
  }
}

/**
 * @param m - Bridge owner.
 * The head is a cantilever. Its heel stands on the last third of the black
 * deck. Moving the forward edge a full 45 units over the first twelve units of
 * rise cuts the distinctive diagonal beneath it. The head can overhang the
 * end of the hull roof at Z = 344 without a vertical support at its nose.
 */
function observationDeck(m: Skin): void {
  stack(
    m,
    "bridge.neck",
    [64, 14, 251, 294, 4],
    [
      [[76, 16, 260, 339, 5], "steel"],
      [[78, 15, 289, 341, 5], "slate"],
      [[93, 14, 307, 353, 5], "steel"],
    ],
    "trench",
    true,
  );

  // With distance merge the thin metal returns, preserving the rising chin,
  // the widest point at Z = 384 and the reverse rake of the panoramic glass.
  // At close range the three banks terminate near Z = 368, 375 and 381.
  // Each rises by four or five units. Narrow two-unit dark shelves divide
  // the rows. Their increasing half-width (15 at the chin to 23 under the
  // glass) gives the bow its flared profile even when viewed from below.
  const steps: Course[] =
    m.level === 2
      ? [
          [[84, 20, 312, 370, 9], "steel", "lower"],
          [[96, 23, 306, 381, 12], "trench"],
        ]
      : [
          [[77, 17, 320, 362, 7], "steel"],
          [[81, 19, 316, 368, 8], "trench", "lower"],
          [[83, 20, 313, 370, 9], "slate"],
          [[85, 19, 312, 370, 9], "carbon"],
          [[90, 21.5, 309, 375, 10], "trench", "middle"],
          [[92, 22, 308, 377, 11], "steel"],
          [[96, 23, 306, 381, 12], "trench", "upper"],
        ];
  // The narrow gold brow is two units tall. A final four-unit bevel
  // reduces the width from 39 to 30, ending in a flat gilt cap at Y = 113.
  steps.push(
    [sill, "steel"],
    [lintel, "glass", "visor"],
    [[109, 19.5, 308, 377, 11], "gold"],
    [[113, 15, 313, 372, 10], "steel"],
  );
  stack(m, "bridge.head", [74, 15, 327, 359, 6], steps, "gold", true);
  // A dark centre breaks up the gold crown in plan. The clipped corners
  // narrow towards the nose, so the inlay stops short of the rounded end.
  // The 17.6-wide channel leaves two gold shoulders 6.2 units wide. A
  // raised ten-unit mast foundation fits down its middle. Seven paired
  // breaks, 6.7 apart, leave the last eight units of the crown unbroken.
  m.pick("bridge.head.crown");
  m.tile("trench", 113.2, -8.8, 8.8, 315, 364);
  if (m.level === 2) return;
  m.box("steel", [-5, 112.8, 317], [5, 114.6, 357]);
  for (const s of [-1, 1]) {
    const x = s * 11.7;
    m.tile("trench", 113.3, x - 0.36, x + 0.36, 318, 364);
    if (m.level) continue;
    for (let i = 0; i < 7; i++) {
      const z = 318 + i * 6.7;
      m.tile("steel", 113.4, x - 2.6, x + 2.6, z, z + 0.54);
      const rail = s * 6.9;
      m.box("slate", [rail - 1.18, 112.7, z], [rail + 1.18, 114.1, z + 5.2]);
    }
  }
  // Five inspection hatch outlines run under the glass shelf. Their
  // 4.7-unit length leaves 1.3 of exposed floor between successive seams.
  if (!m.level) {
    m.pick("bridge.head.keel");
    for (let i = 0; i < 5; i++) {
      const z = 325 + i * 6;
      m.tile("steel", 73.8, -10, 10, z + 4, z + 8.7, down);
      m.tile("carbon", 73.6, -6, 6, z + 4.5, z + 7.8, down);
    }
  }
}

/** Aerial position on a supporting roof, top elevation and base half-width. */
type Aerial = readonly [x: number, z: number, y: number, tip: number, base: number];

/**
 * @param m - Command platform, including its exposed communication stalks.
 * @param site - Roof contact, height and root radius in drawing units.
 * The very thin outer stage must not disappear together with the little
 * collars. Even the simplest representation reaches the same top plane.
 */
function aerial(m: Skin, [x, z, y, tip, base]: Aerial): void {
  const h = tip - y;
  /** @param width - Half-thickness in X and Z. @param floor - Start elevation.
   * @param top - End elevation. @param paint - Finish of this mast section. */
  const rod = (width: number, floor: number, top: number, paint: Paint) => {
    m.box(paint, [x - width, floor, z - width], [x + width, top, z + width]);
  };
  if (m.level === 2) {
    // The far pole has the width of the upper stage plus a 0.01 allowance
    // for its collar. Sink the foot one unit into the supporting roof.
    rod(base * 0.44, y - 1, tip, "steel");
    return;
  }
  // The socket covers the lower 29% and the sleeve reaches to 55%.
  // Two percent of overlap hides their joint, while the bare pole takes
  // up the thin upper silhouette. A pale 0.6-unit band sits just below it.
  rod(base, y - 1, y + h * 0.29, "trench");
  rod(base * 0.43, y + h * 0.27, tip, "slate");
  if (m.level) return;
  rod(base * 0.66, y + h * 0.25, y + h * 0.55, "steel");
  rod(base * 0.92, y + h * 0.48, y + h * 0.52, "ash");
  rod(base * 0.52, tip - 0.9, tip - 0.3, "ash");
}

/**
 * Three distinct mast clusters in side elevation belong to the observation
 * head, the central corridor and the auxiliary tower. Short paired posts
 * fill their bases at intermediate distance. Only near views resolve the
 * secondary whips. Small offsets are authored for clear space around the
 * larger sockets. Each station Z is unique on its roof and forms its ID.
 * The first group of three reaches the elevation landmarks 142, 112 and
 * 99. The smaller sockets range from 0.64 to 1.4 in half-width and land
 * only on their own named support, using its roof elevation as their datum.
 */
const posts: readonly (readonly [owner: string, lastLOD: number, site: Aerial])[] = [
  ["bridge.head", 2, [0, 325, 113, 142, 1.45]],
  ["bridge", 2, [0, 178, 70, 112, 2.7]],
  ["bridge.aux", 2, [0, 236, 83, 99, 1.37]],
  ["bridge.head", 1, [-5, 322, 113, 128, 1]],
  ["bridge.head", 1, [4, 329, 113, 124, 0.84]],
  ["bridge.neck", 1, [0, 284, 76, 100, 1.4]],
  ["bridge.neck", 1, [2, 269, 76, 93, 1]],
  ["bridge.aux", 1, [-6, 251, 83, 94, 0.97]],
  ["bridge", 1, [7, 151, 70, 79, 0.81]],
  ["bridge.head", 0, [0, 335, 114, 121, 0.8]],
  ["bridge.head", 0, [3, 319, 113, 125, 1]],
  ["bridge.head", 0, [-3, 341, 114, 119, 0.64]],
  ["bridge.neck", 0, [6, 282, 76, 89, 0.67]],
  ["bridge.neck", 0, [-5, 262, 76, 84, 0.86]],
  ["bridge.aux", 0, [5, 245, 83, 91, 1.12]],
  ["bridge.aux", 0, [-5, 241, 83, 88, 0.73]],
  ["bridge", 0, [-9, 201, 70, 78, 0.94]],
  ["bridge", 0, [6, 185, 70, 84, 1.25]],
  ["bridge", 0, [-5, 172, 70, 86, 1.26]],
  ["bridge", 0, [-8, 142, 70, 76, 1.32]],
  ["bridge", 0, [9, 124, 70, 77, 0.86]],
];

/**
 * @param m - Command deck. @param seed - Prepared variation key.
 * Follow the rising aft roof with narrow rails. Their feet and caps use
 * the actual neighbouring heights from the spine instead of a single
 * straight slope, so every bend remains attached even with no raised lids.
 */
function fittings(m: Skin, seed: number): void {
  for (const x of rails) {
    if (m.level && x && Math.abs(x) < 12) continue;
    m.pick("bridge.rail" + String(x + 12));
    // A wider 3.6-unit central run still leaves a full unit of clear roof
    // to the nearest 2.4-unit duct on either side at the four-unit pitch.
    const width = x ? 1.2 : 1.8;
    for (const [i, [[y, , z]]] of spineCourses.entries()) {
      const next = spineCourses[i + 1];
      if (!next) break;
      const [[h, , f]] = next;
      // These channels deepen towards the last incline, where their
      // raised ends are visible just behind the long flat command deck.
      // Add 0.8 of depth per course to the initial 1.5. The end of one
      // course (2.3 + 0.8 i) equals the start of the next, closing the join.
      const a = y + 1.5 + 0.8 * i,
        b = h + 2.3 + 0.8 * i;
      m.face(
        x === 0 ? "ash" : "steel",
        up,
        [x - width, a, z],
        [x + width, a, z],
        [x + width, b, f],
        [x - width, b, f],
      );
      for (const s of [-1, 1]) {
        const u = x + s * width;
        m.face("trench", [s, 0, 0], [u, y, z], [u, h, f], [u, b, f], [u, a, z]);
      }
      // Only the two open ends need caps. At each intermediate bend
      // the two neighbouring faces already share the same edge.
      if (!i || i === spineCourses.length - 2) {
        const end = i ? f : z,
          bottom = i ? h : y,
          top = i ? b : a;
        m.face(
          "steel",
          [0, 0, i ? 1 : -1],
          [x - width, bottom, end],
          [x + width, bottom, end],
          [x + width, top, end],
          [x - width, top, end],
        );
      }
    }
  }
  // Two raised rows of access lids border a narrow centre passage. Sample
  // the same fixed addresses on both passes, even if the panel control
  // suppresses fine relief. Each 8.2-wide seal remains a hittable part
  // even on the plainest variant. Lift the smaller lid by 0.8 to 2.7
  // and spread four 0.87-wide fins over its dark recess. The ribs stand
  // 0.18 above the recess, avoiding coincident triangles as the lid moves.
  for (const [i, z] of hatches.entries()) {
    const key = sample(seed, 5200 + i);
    for (const [s, side] of sides) {
      m.pick("bridge." + side + "Hatch" + String(i + 1));
      const x = s * 13.5;
      m.tile("trench", 70.2, x - 4.1, x + 4.1, z, z + 11);
      if (m.level || key * 100 >= m.params.panelDensity) continue;
      const h = 70.8 + key * 1.9;
      m.box(i % 3 ? "steel" : "slate", [x - 3.7, 69.8, z + 0.45], [x + 3.7, h, z + 10.5]);
      m.tile("trench", h + 0.16, x - 2.6, x + 2.6, z + 1.3, z + 9.6);
      for (let j = 0; j < 4; j++) {
        const t = z + 2 + j * 1.9;
        m.tile("slate", h + 0.34, x - 2.48, x + 2.48, t, t + 0.87);
      }
    }
  }
}

/**
 * @param m - Single centreline owner for both sides of the command assembly.
 * @param seed - Variation key for free window and panel sites. It cannot
 * change structural stations, the outer limits of the head or mast height.
 * All dimensions precede the writer's length and beam transforms. Even
 * the widest visor clears the narrowing inner edges of the two shells.
 */
export function bridge(m: Skin, seed: number): void {
  spine(m, seed);
  terraces(m, seed);
  observationDeck(m);
  for (const [owner, level, site] of posts) {
    if (m.level > level) continue;
    m.pick(owner + ".mast" + String(site[1]));
    aerial(m, site);
  }
  if (m.level < 2) fittings(m, seed);
}

/** @param length - Physical lower edge length in drawing units.
 * @param level - LOD index increasing with distance.
 * @returns Rounded cell count. The four-unit pitch spans an occupied bay.
 * At longer range merge pairs and then groups of five. A short bevel
 * always gets one intact pane, never a zero denominator.
 */
function columns(length: number, level: number): number {
  return Math.max(1, Math.round(length / (level === 0 ? 4 : level === 1 ? 8 : 20)));
}

/** @param region - Named observation level or auxiliary block.
 * @param face - Port, starboard or forward facing window group.
 * @returns A structural bank identity independent of the visible cell count. */
function bankId(region: string, face: string): string {
  if (region === "aux") return "bridge.aux." + face;
  if (region === "visor") return "bridge.head.visor." + face;
  return "bridge.head." + region + "-" + face;
}

/** @param facet - Stable index along the rounded visor.
 * @param pane - Column on that particular facet, counted around the contour.
 * @returns The leaf hit identity shared by preparation and close geometry. */
function paneId(facet: number, pane: number): string {
  return "bridge.head.visor.pane" + String(facet) + "-" + String(pane + 1);
}

/**
 * @param add - Construction sink using absolute, unscaled drawing positions.
 * Register physical groups before their children. Narrow lights merge into
 * banks at a distance. The large forward panes have their own near hits and
 * use the frame identity for a coarser surface spanning several panes.
 */
export function bridgeParts(add: AddPart): void {
  add("bridge.aux", "AuxiliaryTower", [0, 76, 244], ["steel", "trench", "slate"]);
  add("bridge.neck", "BridgeSupport", [0, 76, 300], ["steel", "trench", "slate"]);
  add(
    "bridge.head",
    "ObservationDeck",
    [0, 94, 346],
    ["steel", "trench", "carbon", "slate", "gold"],
  );
  add("bridge.head.crown", "ObservationRoof", [0, 113, 340], ["trench", "steel", "slate"]);
  add("bridge.head.keel", "InspectionPanels", [0, 74, 343], ["steel", "carbon"], 0);
  add("bridge.head.visor", "ObservationVisor", [0, 102.5, 367], ["glass", "mint"]);

  // Position individual pane centres halfway along each ruling and halfway
  // across their column. Only the two analytic rim contours are needed here.
  const lower = contour(sill),
    upper = contour(lintel);
  for (let i = 2; i <= 6; i++) {
    const a = lower[i],
      b = lower[i + 1],
      c = upper[i + 1],
      d = upper[i];
    if (!a || !b || !c || !d) throw new RangeError("Incomplete observation visor");
    const { length, point } = paneSurface([a, b, c, d]),
      n = columns(length, 0);
    for (let j = 0; j < n; j++)
      add(paneId(i, j), "WindowPane", point((j + 0.5) / n, 0.5), ["mint"], 0);
  }

  const glass: readonly Paint[] = ["window", "glass"];
  // Centre stations read from each pair of glazed cuts. The last number
  // is the coarsest LOD with that bank. The visor front is handled above.
  // In order, the other numbers are Y halfway up the glass, positive X
  // of its side, side-bank centre Z and the forward flat's own Z.
  for (const [region, y, w, centre, front, last] of [
    ["aux", 77, 14.5, 244, 259.5, 2],
    ["lower", 79, 18, 340, 365, 2],
    ["middle", 87.5, 20.25, 340, 372.5, 1],
    ["upper", 94, 22.5, 341, 379, 1],
    ["visor", 102.5, 21.5, 340, 381, 2],
  ] as const) {
    for (const [s, side] of sides)
      add(bankId(region, side), "WindowBank", [s * w, y, centre], glass, last);
    if (region !== "visor") add(bankId(region, "front"), "WindowBank", [0, y, front], glass, last);
  }
  for (const [s, side] of sides) {
    const prefix = "bridge." + side;
    add(prefix + "Frame", "WindowFrame", [20 * s, 61, 195], ["steel", "trench"], 1);
    for (const [start, end] of banks)
      add(prefix + "Bank" + String(start), "WindowBank", [20 * s, 60.6, (start + end) / 2], glass);
    for (const [i, { w, z, y, sweep }] of galleries.entries())
      add(
        prefix + "Terrace" + String(i + 1),
        "SideGallery",
        [(s * (17 + w)) / 2, y - 5, z - sweep / 2],
        ["slate", "steel", "trench", "ash"],
      );
    for (const [i, z] of hatches.entries())
      add(
        prefix + "Hatch" + String(i + 1),
        "AccessPanel",
        [13.5 * s, 70.2, z + 5.5],
        ["trench", "slate", "steel"],
        1,
      );
  }
  for (const x of rails)
    add(
      "bridge.rail" + String(x + 12),
      "ServiceDuct",
      [x, 54, 62],
      ["trench", "steel", "ash"],
      x && Math.abs(x) < 12 ? 0 : 1,
    );
  for (const [owner, level, [x, z, y]] of posts)
    add(
      owner + ".mast" + String(z),
      "Antenna",
      [x, y, z],
      ["steel", "trench", "slate", "ash"],
      level,
    );
}
