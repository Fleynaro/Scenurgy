import type { BridgeInstallationFit } from "./contract";
import type { Vec3 } from "@scenurgy/contracts";
import type { BridgeRole, Paint } from "../bridge/identity";
import type { TowerStock } from "../bridge/stock";
import { bridgeFlankOutline } from "./shell";

/** Native reference coordinates in metres: Y up, viewports toward -Z, finished deck Y=0.
 * A station band spans two Z cross sections; a width jump is an architectural bay,
 * not a sloped wall. These dimensions describe fabricated components, not mesh samples. */
type Bay = readonly [from: number, to: number, halfWidthAtFrom: number, halfWidthAtTo: number];
type Point = readonly [x: number, z: number];
const root = "bridge.decks",
  overhead = root + ".overhead";
const pitFloor = -1.68,
  pitInner = 1.09,
  pitOuter = 3.38,
  walkHalf = 0.99;
const walkStart = -2.79,
  walkEnd = 5.64,
  pitStart = -2.99,
  pitEnd = 5.56;
const eps = 0.000001;
const up: Vec3 = [0, 1, 0],
  down: Vec3 = [0, -1, 0];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const half = (b: Bay, z: number) => lerp(b[2], b[3], (z - b[0]) / (b[1] - b[0]));
const sideName = (s: number) => (s === 1 ? "starboard" : "port");

/** Bounds check for a closed procedural loop. A broken contour must not silently
 * connect to a zero vector and make a spike through the walkway.
 * @param values - Nonempty local station or corner sequence. @param index - Admitted element. */
function item<T>(values: readonly T[], index: number): T {
  const v = values[index];
  if (v === undefined) throw new RangeError("Incomplete bridge deck boundary");
  return v;
}

/** @param radius - Radius of the round forward viewport, measured at the panel datum.
 * @param divisions - Chords per quadrant. We keep the floor recipe fixed, so contacts
 * and deck geometry meet the lip at precisely the same location at every LOD. */
function roundBow(radius: number, divisions = 16): Bay[] {
  return Array.from({ length: divisions }, (_, i): Bay => {
    const a = (i * Math.PI) / (2 * divisions),
      b = ((i + 1) * Math.PI) / (2 * divisions);
    return [
      -radius * Math.cos(a),
      i + 1 === divisions ? 0 : -radius * Math.cos(b),
      radius * Math.sin(a),
      radius * Math.sin(b),
    ];
  });
}

/** Floor boundary, including the pair of signal stations and the inset rear vestibule. */
function floorPlan(inPod = false): readonly Bay[] {
  const aperture = bridgeFlankOutline;
  // The carrier cannot depend on the disconnected freestanding floor
  // reveal. Extend the existing central-width side floor beneath both
  // end returns to the wall's measured Z stations. The thin remaining
  // overlap is inside the wall thickness (inner toe x=7.52 m).
  const wing: readonly Bay[] = inPod
    ? [
        [1.2, aperture.minZ, 6.85, 6.85],
        [aperture.minZ, aperture.maxZ, 7.56, 7.56],
        [aperture.maxZ, 5.71, 6.85, 6.85],
      ]
    : [
        [1.2, 2.21, 6.85, 6.85],
        [2.21, 4.99, 7.56, 7.56],
        [4.99, 5.71, 6.85, 6.85],
      ];
  return [
    ...roundBow(4.68),
    [0, 0.6, 4.68, 4.68],
    [0.6, 1.2, 3.9, 3.9],
    ...wing,
    [5.71, 6.0, 4.68, 4.68],
    [6.0, 6.6, 3.9, 3.9],
    [6.6, 7.92, 4.7, 6.0],
    [7.92, 11.88, 6.0, 6.0],
    [11.88, 13.2, 6.0, 4.7],
    [13.2, 13.54, 2.71, 2.71],
    [13.54, 14.98, 2.4, 2.4],
    [14.98, 17.01, 3.0, 3.0],
    [17.01, 18.31, 2.4, 2.4],
    [18.31, 18.91, 1.14, 1.14],
  ];
}
const plan = floorPlan();
const fittedPlan = floorPlan(true);

/** The pits end in a near-elliptical quadrant toward the forward visor, with a small
 * clipped corner at the opposite end. A cubic sweep is easier to service than a sampled
 * contour and has a truly straight continuation once it reaches the console run. */
function pitBands(): Bay[] {
  const endZ = 0.92;
  const sample = (t: number): Point => {
    const u = 1 - t;
    const cubic = (a: number, b: number, c: number, d: number) =>
      u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
    return [cubic(pitInner, 2.37, pitOuter, pitOuter), cubic(pitStart, -2.84, -1.1, endZ)];
  };
  return [
    ...Array.from({ length: 12 }, (_, i): Bay => {
      const [xa, za] = sample(i / 12),
        [xb, zb] = sample((i + 1) / 12);
      return [za, zb, xa, xb];
    }),
    [endZ, 5.23, pitOuter, pitOuter],
    [5.23, pitEnd, pitOuter, 3.05],
  ];
}
const wells = pitBands();

/** Horizontal trapezoid (or a triangle at the bow tip), without collapsed quads.
 * @param a,b,c,d - XZ perimeter corners in cyclic order.
 * @param interiorY - Normal sign of the physical surface, independent of sidedness.
 * @param solid - Include this exact surface in gameplay contact geometry. */
function flat(
  yard: TowerStock,
  id: string,
  role: BridgeRole,
  paint: Paint,
  y: number,
  interiorY: 1 | -1,
  a: Point,
  b: Point,
  c: Point,
  d: Point,
  solid = false,
) {
  const xyz = (p: Point): Vec3 => [p[0], y, p[1]];
  const n = interiorY === 1 ? up : down;
  if (Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]) < eps)
    yard.faceOf(id, role, paint, n, xyz(a), xyz(c), xyz(d), undefined, solid);
  else if (Math.abs(c[0] - d[0]) + Math.abs(c[1] - d[1]) < eps)
    yard.faceOf(id, role, paint, n, xyz(a), xyz(b), xyz(c), undefined, solid);
  else yard.faceOf(id, role, paint, n, xyz(a), xyz(b), xyz(c), xyz(d), solid);
}

/** Vertical side, extruded between two plan points. @param outside - Direction seen from
 * air (the inside of a well is air). @param top,bottom - Face limits in metres. */
function edge(
  yard: TowerStock,
  id: string,
  role: BridgeRole,
  paint: Paint,
  a: Point,
  b: Point,
  outside: Vec3,
  top: number,
  bottom: number,
  solid = false,
) {
  if (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < eps) return;
  yard.faceOf(
    id,
    role,
    paint,
    outside,
    [a[0], top, a[1]],
    [b[0], top, b[1]],
    [b[0], bottom, b[1]],
    [a[0], bottom, a[1]],
    solid,
  );
}

/** Floors are assembled out of open station runs. Unlike overlapping solid boxes they
 * have neither invisible internal end walls nor a hidden slab underneath the pit mouth. */
export function buildPressureDeck(yard: TowerStock, sealFlankFloor = false) {
  const layout = sealFlankFloor ? fittedPlan : plan;
  const pressure = root + ".pressure",
    wellRoot = root + ".pits";
  yard.name(pressure, "floor", [0, 0, 6.3]);
  yard.name(wellRoot, "well", [0, pitFloor, 1.3]);
  for (const [k, b] of layout.entries()) {
    const breaks = [
      ...new Set([b[0], b[1], walkStart, walkEnd, ...wells.flatMap((p) => [p[0], p[1]])]),
    ]
      .filter((z) => z >= b[0] && z <= b[1])
      .sort((a, c) => a - c);
    for (let i = 1; i < breaks.length; i++) {
      const za = item(breaks, i - 1),
        zb = item(breaks, i);
      if (zb - za < eps) continue;
      const mid = (za + zb) / 2,
        wa = half(b, za),
        wb = half(b, zb);
      const well = wells.find((p) => p[0] < mid && mid < p[1]);
      const access = mid > walkStart && mid < walkEnd;
      const wellA = well ? half(well, za) : 0,
        wellB = well ? half(well, zb) : 0;
      for (const s of [-1, 1]) {
        const side = sideName(s),
          id = pressure + "." + side,
          pit = wellRoot + "." + side;
        const upper = (ai: number, bi: number, ao: number, bo: number, id: string) => {
          if (Math.min(ao - ai, bo - bi) < -eps || Math.max(ao - ai, bo - bi) < eps) return;
          const a: Point = [s * ai, za],
            b: Point = [s * ao, za],
            c: Point = [s * bo, zb],
            d: Point = [s * bi, zb];
          flat(yard, id, "deck", "deck", 0, 1, a, b, c, d, true);
          flat(yard, id, "deck", "rib", -0.11, -1, a, b, c, d);
        };
        upper(
          well ? wellA : access ? walkHalf : 0,
          well ? wellB : access ? walkHalf : 0,
          wa,
          wb,
          id,
        );
        edge(
          yard,
          id,
          "deck",
          "rib",
          [s * wa, za],
          [s * wb, zb],
          [s, 0, (wa - wb) / (zb - za)],
          0,
          -0.11,
        );
        if (!well) continue;
        upper(access ? walkHalf : 0, access ? walkHalf : 0, pitInner, pitInner, id + ".stringer");
        const a: Point = [s * pitInner, za],
          b: Point = [s * wellA, za],
          c: Point = [s * wellB, zb],
          d: Point = [s * pitInner, zb];
        flat(yard, pit + ".pan", "floor", "deck", pitFloor, 1, a, b, c, d, true);
        flat(yard, pit + ".underskin", "floor", "rib", pitFloor - 0.12, -1, a, b, c, d);
        edge(yard, pit + ".keel", "wall", "panel", a, d, [s, 0, 0], 0, pitFloor - 0.12, true);
        edge(
          yard,
          pit + ".cheek",
          "wall",
          "panel",
          b,
          c,
          [-s, 0, (wellB - wellA) / (zb - za)],
          0,
          pitFloor - 0.12,
          true,
        );
        if (za <= pitStart + eps)
          edge(yard, pit + ".fore", "wall", "rib", a, b, [0, 0, 1], 0, pitFloor - 0.12, true);
        if (zb >= pitEnd - eps)
          edge(yard, pit + ".aft", "wall", "rib", d, c, [0, 0, -1], 0, pitFloor - 0.12, true);
      }
    }
    const next = layout[k + 1],
      to = next?.[2] ?? 0;
    for (const s of [-1, 1])
      edge(
        yard,
        pressure + "." + sideName(s),
        "trim",
        "rib",
        [s * b[3], b[1]],
        [s * to, b[1]],
        [0, 0, Math.sign(b[3] - to)],
        0,
        -0.11,
      );
  }
}

/** Build a 27 mm removable polished steel sheet: the 2.8 mm arris catches actual
 * changing lights on the slope, not a bright line painted across the top. The flat lands
 * meet the bevel tangentially in plan and the small boundary is below the shoe surface.
 * @param yard - Room-local stock working in metres. @param id - Stable cassette owner.
 * @param z - Longitudinal centre. @param depth - Effective length excluding the dry joint. */
function watchCassette(yard: TowerStock, id: string, z: number, depth: number) {
  const lip = 0.0028,
    halfDepth = depth / 2;
  const corners: readonly Point[] = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const ring = (corner: Point, height: number, inset: number): Vec3 => [
    corner[0] * (walkHalf - inset),
    height,
    z + corner[1] * (halfDepth - inset),
  ];
  const face = (height: number, inset: number, normal: Vec3, contact: boolean) => {
    const v = corners.map((c) => ring(c, height, inset));
    yard.faceOf(
      id,
      "plate",
      "deck",
      normal,
      item(v, 0),
      item(v, 1),
      item(v, 2),
      item(v, 3),
      contact,
    );
  };
  yard.name(id, "plate", [0, -0.0135, z]);
  face(0, lip, up, true);
  face(-0.027, 0, down, false);
  for (const [i, a] of corners.entries()) {
    const b = item(corners, (i + 1) % 4),
      nx = (a[0] + b[0]) / 2,
      nz = (a[1] + b[1]) / 2;
    const A = ring(a, -lip, 0),
      B = ring(b, -lip, 0);
    yard.faceOf(id, "plate", "deck", [nx, 1, nz], A, B, ring(b, 0, lip), ring(a, 0, lip), true);
    yard.faceOf(
      id,
      "plate",
      "deck",
      [nx, 0, nz],
      ring(a, -0.027, 0),
      ring(b, -0.027, 0),
      B,
      A,
      true,
    );
  }
}

/** Seven removable walkway cassettes with clips, inset dry joints and an unbroken structural
 * backing. No invented waist-high handrail obscures the crew desks. @param seed - Changes
 * the orientation of just the reversible fastener marks, never the walkway or openings. */
export function buildWatchWalk(yard: TowerStock, seed: number) {
  const id = root + ".watchWalk",
    depth = walkEnd - walkStart;
  yard.name(id, "deck", [0, 0, (walkStart + walkEnd) / 2]);
  yard.box(
    id + ".backing",
    "frame",
    "matte",
    [0, -0.072, (walkStart + walkEnd) / 2],
    [walkHalf * 2, 0.09, depth],
    true,
  );
  for (let i = 0; i < 7; i++) {
    const z = walkStart + ((i + 0.5) * depth) / 7,
      k = id + ".cassette." + String(i);
    watchCassette(yard, k, z, depth / 7 - 0.0035);
    if (yard.lod === 2) continue;
    for (const s of [-1, 1]) {
      const x = s * 0.748,
        side = k + "." + sideName(s);
      // A relieved socket with flush exposed latch and narrower screwdriver notch.
      yard.box(
        side + ".socket",
        "seal",
        "matte",
        [x, 0.0006, z + depth / 14 - 0.062],
        [0.088, 0.0012, 0.125],
      );
      yard.box(
        side + ".latch",
        "trim",
        "rib",
        [x, 0.0019, z + depth / 14 - 0.062],
        [0.062, 0.0014, 0.095],
      );
      if (yard.lod === 0)
        yard.box(
          side + ".slot",
          "seam",
          "matte",
          [x, 0.003, z + depth / 14 - 0.062],
          (seed + i + s) & 1 ? [0.027, 0.001, 0.006] : [0.006, 0.001, 0.027],
        );
    }
  }
}

/** Principal panel lines cross the aft chart room and side ranks. Rims taper along the
 * forebody, rather than continuing through the wells or outside the pressure hull. */
function floorTrim(yard: TowerStock) {
  if (yard.lod === 2) return;
  const id = root + ".finish";
  yard.name(id, "trim", [0, 0, 7]);
  // The aft chamber has four broad access panels, with a clear path through the bulkheads.
  for (const s of [-1, 1]) {
    for (const x of [2.64, 4.59])
      yard.box(
        id + "." + sideName(s) + ".long." + String(Math.round(x * 10)),
        "seam",
        "panel",
        [s * x, 0.0016, 9.9],
        [0.0045, 0.0032, x > 4 ? 5.71 : 6.37],
      );
    for (const [index, z] of [6.76, 9.88, 13.04].entries())
      yard.box(
        id + "." + sideName(s) + ".cross." + String(index),
        "seam",
        "panel",
        [s * 2.35, 0.0016, z],
        [4.66, 0.0032, 0.0045],
      );
    const pit = root + ".pits." + sideName(s);
    // Rolled cap strips and butt seams finish the edge of the cockpit wells, not railings.
    for (const [j, p] of wells.entries()) {
      const a: Vec3 = [s * (p[2] + 0.025), 0.008, p[0]],
        b: Vec3 = [s * (p[3] + 0.025), 0.008, p[1]];
      yard.beam(pit + ".coaming." + String(j), "trim", "rib", a, b, 0.046, 0.017);
    }
    for (const [i, z] of [1.41, 3.6, 5.52].entries())
      yard.box(
        id + "." + sideName(s) + ".outrigger." + String(i),
        "seam",
        "rib",
        [s * 5.1, 0.002, z],
        [3.22, 0.004, 0.005],
      );
    for (const [i, z] of [-2.4, -1.8, -1.1, -0.28, 0.6].entries()) {
      // Short panel joints in the annular apron point radially toward the nose.
      const angle = Math.acos(Math.min(1, Math.max(0, -z / 4.68)));
      if (z >= 0) continue;
      const v: Vec3 = [s * Math.sin(angle), 0, -Math.cos(angle)];
      yard.beam(
        id + "." + sideName(s) + ".radial." + String(i),
        "seam",
        "panel",
        [v[0] * 3.82, 0.0016, v[2] * 3.82],
        [v[0] * 4.61, 0.0016, v[2] * 4.61],
        0.0045,
        0.0032,
      );
    }
  }
}

/** Closed stock for a continuous rectangular/trapezoidal overhead zone. Internal station
 * faces are omitted: adjacent sections of the same cassette share their boundary. */
function layRoof(yard: TowerStock, id: string, bands: readonly Bay[], inner: number, y: number) {
  for (const [i, b] of bands.entries()) {
    if (b[3] <= inner && b[2] <= inner) continue;
    for (const s of [-1, 1]) {
      const a: Point = [s * inner, b[0]],
        d: Point = [s * inner, b[1]],
        p: Point = [s * b[2], b[0]],
        q: Point = [s * b[3], b[1]];
      flat(yard, id, "roof", "shell", y, -1, a, p, q, d, true);
      flat(yard, id, "roof", "shell", y + 0.09, 1, a, p, q, d);
      edge(yard, id, "roof", "shell", p, q, [s, 0, (b[2] - b[3]) / (b[1] - b[0])], y + 0.09, y);
      if (inner > 0) edge(yard, id, "roof", "shell", a, d, [-s, 0, 0], y + 0.09, y);
      if (i === 0) edge(yard, id, "roof", "shell", a, p, [0, 0, -1], y + 0.09, y);
      const x = bands[i + 1]?.[2] ?? inner;
      edge(yard, id, "roof", "shell", q, [s * x, b[1]], [0, 0, Math.sign(b[3] - x)], y + 0.09, y);
    }
  }
}

/** A bevelled eight-corner luminous lens with an independent painted housing. Tessellation
 * is small and analytic; the coplanar top of a lens never coincides with the housing. */
function lens(yard: TowerStock, id: string, x: number, z: number, y: number, w: number, d: number) {
  yard.name(id, "lamp", [x, y, z]);
  const bevel = Math.min(0.045, w * 0.2, d * 0.15);
  const corners: readonly Point[] = [
    [-w / 2 + bevel, -d / 2],
    [w / 2 - bevel, -d / 2],
    [w / 2, -d / 2 + bevel],
    [w / 2, d / 2 - bevel],
    [w / 2 - bevel, d / 2],
    [-w / 2 + bevel, d / 2],
    [-w / 2, d / 2 - bevel],
    [-w / 2, -d / 2 + bevel],
  ];
  if (yard.lod === 2) {
    yard.box(id + ".face", "lamp", "lamp", [x, y + 0.01, z], [w, 0.02, d]);
    return;
  }
  yard.box(id + ".flange", "housing", "panel", [x, y + 0.057, z], [w + 0.084, 0.052, d + 0.065]);
  for (let i = 0; i < 8; i++) {
    const a = item(corners, i),
      b = item(corners, (i + 1) % 8),
      A: Vec3 = [x + a[0], y, z + a[1]],
      B: Vec3 = [x + b[0], y, z + b[1]];
    yard.faceOf(id + ".face", "lamp", "lamp", down, [x, y, z], A, B);
    yard.faceOf(
      id + ".reveal",
      "seal",
      "rib",
      [a[0] + b[0], 0, a[1] + b[1]],
      A,
      B,
      [B[0], y + 0.038, B[2]],
      [A[0], y + 0.038, A[2]],
    );
  }
}

/** Crown sheet, dropped outboard soffits, transverse light cassettes, axial coolant trunks
 * and visible joints. All descendants share the overhead prefix for a real inspection peel. */
/** Transverse width of the assembly including the largest ring at ±2.52 m.
 * An installed hull's local setback must clear the full width, not its axis. */
const serviceAxis = 2.52,
  serviceCollarRadius = 0.405;
export const bridgeServiceHalfWidth = serviceAxis + serviceCollarRadius;

export function buildOverhead(yard: TowerStock, fit?: BridgeInstallationFit) {
  yard.name(overhead, "roof", [0, 2.88, 5.4]);
  const crown: Bay[] = [
    ...roundBow(3.92),
    [0, 0.6, 3.92, 3.92],
    [0.6, 6.6, 3.24, 3.24],
    [6.6, 13.2, 3.13, 3.13],
  ];
  layRoof(yard, overhead + ".crown", crown, 0, 2.88);
  layRoof(
    yard,
    overhead + ".wing",
    [
      [1.2, 2.21, 6.86, 6.86],
      [2.21, 4.99, 7.53, 7.53],
      [4.99, 5.72, 6.86, 6.86],
      [5.72, 6, 4.68, 4.68],
    ],
    3.24,
    2.4,
  );
  layRoof(
    yard,
    overhead + ".chartSoffit",
    [
      [6.6, 7.92, 4.7, 6],
      [7.92, 11.88, 6, 6],
      [11.88, 13.2, 6, 4.7],
    ],
    3.13,
    2.49,
  );
  layRoof(
    yard,
    overhead + ".vestibule",
    plan.filter((b) => b[0] >= 13.2),
    0,
    2.65,
  );
  // Upstands close the change in ceiling height; neither end is a bulkhead across the path.
  for (const s of [-1, 1]) {
    for (const [k, x, z0, z1, y] of [
      [0, 3.24, 1.2, 6, 2.4],
      [1, 3.13, 6.6, 13.2, 2.49],
    ] as const)
      edge(
        yard,
        overhead + ".return." + sideName(s) + "." + String(k),
        "frame",
        "rib",
        [s * x, z0],
        [s * x, z1],
        [-s, 0, 0],
        2.88,
        y,
        true,
      );
  }
  // Six tiny annunciator cartridges over the bow. Their red lenses sit below the
  // housing, not baked into its colour. At medium distance a bank reads as one lens.
  for (const s of [-1, 1])
    for (const [n, offset] of [0.33, 1.06, 1.79].entries()) {
      const k = overhead + ".annunciator." + sideName(s) + "." + String(n),
        x = s * offset;
      yard.box(k, "housing", "panel", [x, 2.857, -2.2], [0.375, 0.092, 0.225]);
      if (yard.lod === 2) continue;
      const cols = yard.lod === 0 ? 5 : 1,
        rows = yard.lod === 0 ? 4 : 1;
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          const cx = x + 0.268 * ((i + 0.5) / cols - 0.5),
            cz = -2.2 + 0.145 * ((j + 0.5) / rows - 0.5);
          const w = yard.lod === 0 ? 0.016 : 0.068,
            d = yard.lod === 0 ? 0.011 : 0.031;
          flat(
            yard,
            k + ".lamp." + String(i) + "." + String(j),
            "lamp",
            "red",
            2.809,
            -1,
            [cx - w, cz - d],
            [cx + w, cz - d],
            [cx + w, cz + d],
            [cx - w, cz + d],
          );
        }
    }
  for (const [i, z] of [-1.3, 3.595, 9.89].entries()) {
    const k = overhead + ".lightBank." + String(i);
    // The aft projector occupies the centre of its lamp bank.
    yard.name(k, "bay", [0, 2.82, z]);
    for (const s of [-1, 1])
      for (let n = 0; n < 6; n++) {
        if ((i === 2 && n < 2) || (i === 0 && n === 5)) continue;
        const x = s * (0.337 + n * 0.675);
        lens(yard, k + "." + sideName(s) + "." + String(n), x, z, 2.785, 0.226, 0.97);
      }
  }
  for (const s of [-1, 1]) {
    const id = overhead + ".consoleLights." + sideName(s);
    yard.name(id, "bay", [s * 4.62, 2.48, 9.9]);
    for (const [j, z] of [7.72, 8.82, 9.9, 10.98, 12.08].entries())
      lens(
        yard,
        id + "." + String(j),
        s * (j === 0 || j === 4 ? 4.51 : 4.64),
        z,
        2.46,
        j === 0 || j === 4 ? 1.64 : 1.9,
        j === 0 || j === 4 ? 0.46 : 0.57,
      );
    const pipe = overhead + ".services." + sideName(s),
      x = s * serviceAxis;
    // The survey's loose services can run to the original visor on a standalone
    // study. An actual ship may end them under its roof, with cap geometry at
    // the new endpoint and the original aft station untouched.
    const lead = fit?.serviceLeadZ ?? -3.5;
    yard.drum(
      pipe + ".trunk",
      "pipe",
      "rib",
      [x, 2.64, lead],
      "z",
      fit ? 13.27 - lead : 16.77,
      [0.373, 0.373],
      yard.lod === 0 ? 16 : yard.lod === 1 ? 10 : 8,
    );
    if (yard.lod < 2) {
      for (const [j, home] of [-3.34, -1.91, 0.54, 2.6, 4.56, 6.3, 8.02, 10.81, 12.99].entries()) {
        // Keep the terminal collar and stable IDs of the surviving supports.
        const z = fit && j === 0 ? Math.max(home, lead + 0.16) : home;
        if (fit && z < lead) continue;
        yard.drum(
          pipe + ".collar." + String(j),
          "collar",
          "panel",
          [x, 2.64, z],
          "z",
          0.087,
          [serviceCollarRadius, serviceCollarRadius],
          yard.lod === 0 ? 12 : 8,
        );
      }
      const lineLead = fit ? Math.max(-3.38, lead + 0.12) : -3.38;
      for (const t of [-1, 1])
        yard.drum(
          pipe + ".line." + (t === 1 ? "upper" : "lower"),
          "pipe",
          "panel",
          [x + s * t * 0.272, 2.401, lineLead],
          "z",
          fit ? 13.2 - lineLead : 16.58,
          [0.022, 0.022],
          yard.lod === 0 ? 6 : 5,
        );
    }
  }
  for (const [j, z] of [0.9, 6.3].entries()) {
    const k = overhead + ".transom." + String(j);
    yard.box(k, "beam", "rib", [0, 2.72, z], [4.18, 0.34, 0.34], true);
    if (yard.lod === 0)
      for (let i = 0; i < 5; i++) {
        yard.box(
          k + ".cap." + String(i),
          "housing",
          "panel",
          [(i - 2) * 0.84, 2.525, z],
          [0.778, 0.15, 0.43],
        );
        yard.box(
          k + ".insert." + String(i),
          "trim",
          "rib",
          [(i - 2) * 0.84, 2.445, z],
          [0.54, 0.018, 0.3],
        );
      }
  }
  if (yard.lod === 0) {
    // Unlike the three emissive banks these are opaque removable ceiling panels. Slightly
    // raised seams, not painted shadows, separate the plates underneath the lit cassettes.
    for (const [row, z] of [-0.04, 1.84, 5.36, 7.22, 12.56].entries()) {
      const k = overhead + ".cassette." + String(row);
      for (let j = 0; j < 10; j++) {
        const x = (j - 4.5) * 0.62;
        yard.box(k + ".tile." + String(j), "plate", "panel", [x, 2.85, z], [0.578, 0.072, 1.14]);
      }
    }
    for (const [i, z] of [2.68, 4.51, 8.08, 11.71].entries())
      yard.box(overhead + ".spine." + String(i), "rib", "rib", [0, 2.8, z], [6.35, 0.075, 0.16]);
  }
}

/** Build only this standalone deck system, in the unscaled GLB-world room frame.
 * @param yard - Module-owned two-pass stock allocator; no global renderer state.
 * @param seed - Cosmetic latch orientation seed, independent of structural LOD.
 * @param fit - Terminates the local service trunks behind the host's outer skin. */
export function buildDecks(yard: TowerStock, seed = 1, fit?: BridgeInstallationFit): void {
  yard.name(root, "deck", [0, 0, 0]);
  buildPressureDeck(yard, fit?.sealFlankFloor);
  buildWatchWalk(yard, seed);
  floorTrim(yard);
  buildOverhead(yard, fit);
}
