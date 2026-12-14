/** Geometry used by the static joined-route verifier. Coordinates in this module have *already*
 * been read from the final indexed buffers. One integral tick is 0.5 mm. */
export type Point = readonly [number, number, number];
export type Axis = 0 | 1 | 2;
export type MeshRefusal = "InvalidMesh" | "BudgetExceeded";

export interface RouteMesh {
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
}

export interface Face {
  readonly points: readonly [Point, Point, Point];
  readonly min: Point;
  readonly max: Point;
  /** Unnormalized outward normal. The small local integer domain makes these products exact. */
  readonly normal: Point;
}

export interface WalkBox {
  readonly min: Point;
  readonly max: Point;
  /** The two longitudinal ends are closed. Historical callers use X. */
  readonly alongAxis?: 0 | 2;
  /** Preserve the open forward end before a rising stair tread. */
  readonly omitUpperX: boolean;
}

/** Bounds precede decoding/allocation, including buffers containing mostly unreferenced vertices. */
export const meshLimits = {
  vertices: 8192,
  faces: 4096,
  maxLocalTicks: 128000,
  ticksPerMetre: 2000,
} as const;

/**
 * Decode final Float32 geometry into a bounded exact lattice without rounding. An off-grid input
 * is outside this physical reference edition, not a nearly correct stair we may snap into place.
 * @param mesh - One independently indexed renderer or contact stream; no part labels required.
 * @param origin - Requested world-space anchor in half-mm ticks, far from zero is allowed.
 * @param range - Road neighbours use a separate, bounded clearance stencil.
 * @returns Validated triangles or a bounded refusal, never an empty surface on bad input.
 */
export function readFaces(
  mesh: RouteMesh | undefined,
  origin: Point,
  range: "local" | "road-clearance" = "local",
): readonly Face[] | MeshRefusal {
  if (
    !mesh ||
    !(mesh.positions instanceof Float32Array) ||
    !(mesh.indices instanceof Uint16Array || mesh.indices instanceof Uint32Array) ||
    !(mesh.positions.buffer instanceof ArrayBuffer) ||
    !(mesh.indices.buffer instanceof ArrayBuffer)
  )
    return "InvalidMesh";
  const p = mesh.positions,
    indices = mesh.indices;
  if (p.length > meshLimits.vertices * 3 || indices.length > meshLimits.faces * 3)
    return "BudgetExceeded";
  if (!p.length || p.length % 3 || !indices.length || indices.length % 3) return "InvalidMesh";
  // A road origin and an obstacle can sit at opposing edges of the same
  // 128 m stock frame. Decode the whole obstacle, not cropped coverage or a
  // guessed floor. The doubled bound still keeps normal products exact in
  // Number (differences ≤ 512,000 ticks); clipping uses BigInt.
  const maxLocal = meshLimits.maxLocalTicks * (range === "road-clearance" ? 2 : 1);
  const vertices: Point[] = [];
  for (let k = 0; k < p.length; k += 3) {
    const x = p[k],
      y = p[k + 1],
      z = p[k + 2];
    if (x === undefined || y === undefined || z === undefined) return "InvalidMesh";
    const v: Point = [
      x * meshLimits.ticksPerMetre - origin[0],
      y * meshLimits.ticksPerMetre - origin[1],
      z * meshLimits.ticksPerMetre - origin[2],
    ];
    if (!v.every((n) => Number.isSafeInteger(n) && Math.abs(n) <= maxLocal)) return "InvalidMesh";
    vertices.push(v);
  }
  const faces: Face[] = [];
  for (let k = 0; k < indices.length; k += 3) {
    const i = indices[k],
      j = indices[k + 1],
      l = indices[k + 2];
    if (i === undefined || j === undefined || l === undefined) return "InvalidMesh";
    const a = vertices[i],
      b = vertices[j],
      c = vertices[l];
    if (!a || !b || !c) return "InvalidMesh";
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      u = c[0] - a[0],
      v = c[1] - a[1],
      w = c[2] - a[2];
    const normal: Point = [y * w - z * v, z * u - x * w, x * v - y * u];
    if (normal.every((n) => n === 0)) return "InvalidMesh";
    faces.push({
      points: [a, b, c],
      normal,
      min: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
      max: [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])],
    });
  }
  return faces;
}

/** @param faces - A bounded solid contributor, never an open clearance sheet.
 * @returns True for one closed, orientable, positive-volume shell. Match
 * geometric edges, not buffer indices: the visible stock splits flat normals.
 * A detached patch under a floating lane cannot impersonate its underside. */
export function isClosedIndexedShell(faces: readonly Face[]) {
  const edges = new Map<string, number>(),
    used = new Set<string>();
  const next = faces.map(() => [] as number[]);
  let volume = 0n;
  for (const [i, f] of faces.entries()) {
    const [a, b, c] = f.points;
    // Six times the signed tetrahedral volume about the frame origin.
    // Reconstruct its cross product exactly from the vertices: finer
    // indexed stream decoders can retain only the signs of their normals.
    const x = BigInt(b[0] - a[0]),
      y = BigInt(b[1] - a[1]),
      z = BigInt(b[2] - a[2]),
      u = BigInt(c[0] - a[0]),
      v = BigInt(c[1] - a[1]),
      w = BigInt(c[2] - a[2]);
    const nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u;
    if (nx === 0n && ny === 0n && nz === 0n) return false;
    volume += BigInt(a[0]) * nx + BigInt(a[1]) * ny + BigInt(a[2]) * nz;
    for (const [p, q] of [
      [a, b],
      [b, c],
      [c, a],
    ] as const) {
      const x = p.join(","),
        y = q.join(","),
        key = x + "/" + y,
        reverse = y + "/" + x;
      if (used.has(key)) return false;
      used.add(key);
      const other = edges.get(reverse);
      if (other === undefined) edges.set(key, i);
      else {
        edges.delete(reverse);
        next[i]?.push(other);
        next[other]?.push(i);
      }
    }
  }
  if (edges.size || volume <= 0n) return false;
  const reached = new Set([0]);
  for (const i of reached) for (const j of next[i] ?? []) reached.add(j);
  return reached.size === faces.length;
}

/** Homogeneous integer coordinates allow exact plane intersections, even off the input lattice. */
export type HPoint = readonly [bigint, bigint, bigint, bigint];

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a,
    y = b < 0n ? -b : b;
  while (y) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/** @param a - Previous clipped vertex. @param b - Current vertex.
 * @param da - Signed plane numerator for a. @param db - Opposite-signed numerator for b.
 * @returns Intersection in reduced homogeneous coordinates; no approximate "on plane" tolerance. */
function crossing(a: HPoint, b: HPoint, da: bigint, db: bigint): HPoint {
  if (da === 0n) return a;
  if (db === 0n) return b;
  const aw = db < 0n ? -db : db,
    bw = da < 0n ? -da : da;
  const x = aw * a[0] + bw * b[0],
    y = aw * a[1] + bw * b[1],
    z = aw * a[2] + bw * b[2],
    w = aw * a[3] + bw * b[3];
  const g = gcd(gcd(x, y), gcd(z, w));
  return [x / g, y / g, z / g, w / g];
}

/** @param polygon - Convex portion of a face remaining after earlier planes.
 * @param distance - Exact homogeneous numerator, positive on the included side.
 * @returns Closed plane intersection; no rounded or tolerance-inflated coordinates. */
export function clipExactPlane(
  polygon: readonly HPoint[],
  distance: (vertex: HPoint) => bigint,
): HPoint[] {
  let a = polygon.at(-1);
  if (!a) return [];
  const out: HPoint[] = [];
  let da = distance(a);
  for (const b of polygon) {
    const db = distance(b);
    if (da >= 0n !== db >= 0n) out.push(crossing(a, b, da, db));
    if (db >= 0n) out.push(b);
    a = b;
    da = db;
  }
  return out;
}

/** @param polygon - Current exact polygon. @param axis - Plane normal axis.
 * @param offset - Signed plane coordinate. @param keepAbove - Which half is admitted. */
function clip(polygon: readonly HPoint[], axis: Axis, offset: bigint, keepAbove: boolean) {
  return clipExactPlane(polygon, (p) => {
    const delta = p[axis] - offset * p[3];
    return keepAbove ? delta : -delta;
  });
}

/**
 * Exact narrow phase for a triangle vs the route air volume. A centerline or AABB alone would
 * miss a shoulder scrape or falsely reject a pitched roof whose projected corners straddle the box.
 * @param face - Single indexed triangle, including arbitrarily oriented faces.
 * @param box - A support-level walk prism in local ticks.
 * @returns True for a real obstruction. Floor/head/side tangency is legal at the exact certified
 * boundary; a cap anywhere inside the prism, even one with zero X thickness, is not.
 */
export function obstructs(face: Face, box: WalkBox): boolean {
  const along = box.alongAxis ?? 0;
  const across = along === 0 ? 2 : 0;
  if (
    face.max[along] < box.min[along] ||
    (box.omitUpperX ? face.min[along] >= box.max[along] : face.min[along] > box.max[along]) ||
    face.max[1] <= box.min[1] ||
    face.min[1] >= box.max[1] ||
    face.max[across] <= box.min[across] ||
    face.min[across] >= box.max[across]
  )
    return false;
  let polygon: HPoint[] = face.points.map(([x, y, z]) => [BigInt(x), BigInt(y), BigInt(z), 1n]);
  for (const axis of [0, 1, 2] as const) {
    polygon = clip(polygon, axis, BigInt(box.min[axis]), true);
    polygon = clip(polygon, axis, BigInt(box.max[axis]), false);
    if (!polygon.length) return false;
  }
  // Within a convex closed intersection, a strict bound removes the whole polygon only when
  // every vertex lies on its supporting plane. Otherwise the centroid satisfies all such bounds.
  const notOn = (axis: Axis, v: number) => polygon.some((p) => p[axis] !== BigInt(v) * p[3]);
  return (
    notOn(1, box.min[1]) &&
    notOn(1, box.max[1]) &&
    notOn(across, box.min[across]) &&
    notOn(across, box.max[across]) &&
    (!box.omitUpperX || notOn(along, box.max[along]))
  );
}

/** A closed XZ rectangle in the same local half-mm lattice as a decoded face. */
export interface HorizontalPatch {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

/** Clip the actual finite face in its exact frame. Keep fractional corner
 * intersections in homogeneous coordinates rather than rounding a height. */
function clippedPatch(face: Face, p: HorizontalPatch): readonly HPoint[] {
  let poly: HPoint[] = face.points.map(([x, y, z]) => [BigInt(x), BigInt(y), BigInt(z), 1n]);
  for (const [axis, boundary, above] of [
    [0, p.x0, true],
    [0, p.x1, false],
    [2, p.z0, true],
    [2, p.z1, false],
  ] as const) {
    poly = clip(poly, axis, BigInt(boundary), above);
    if (!poly.length) break;
  }
  return poly;
}

/** @param face - Exact indexed triangle. @param patch - Closed XZ rectangle in the same ticks.
 * @returns Outward integer bounds for the actual clipped elevation, including shared edges,
 * or no intersection. Homogeneous denominators stay positive. One tick of outward rounding
 * is conservative; it is never written back into the source. */
export function clippedPatchElevation(face: Face, patch: HorizontalPatch) {
  const range = clippedPatch(face, patch);
  if (!range.length) return undefined;
  const floor = (n: bigint, d: bigint) => n / d - BigInt(n < 0n && n % d !== 0n);
  let min = Infinity,
    max = -Infinity;
  for (const [, y, , w] of range) {
    min = Math.min(min, Number(floor(y, w)));
    max = Math.max(max, Number(-floor(-y, w)));
  }
  return { min, max };
}

function hasProjectedArea(poly: readonly HPoint[]) {
  const a = poly[0];
  if (!a) return false;
  for (let i = 1; i + 1 < poly.length; i++) {
    const b = poly[i],
      c = poly[i + 1];
    if (!b || !c) return false;
    // Multiplying by the shared positive denominators preserves whether this
    // XZ determinant is zero, even on a fractional clipped corner.
    const x = b[0] * a[3] - a[0] * b[3],
      z = b[2] * a[3] - a[2] * b[3],
      u = c[0] * a[3] - a[0] * c[3],
      v = c[2] * a[3] - a[2] * c[3];
    if (x * v !== z * u) return true;
  }
  return false;
}

/** Is a real portion of this complete indexed shell entirely above the closed
 * XZ patch, including every clipped edge? A shell cannot enclose space below
 * the plane there without a lower boundary. Empty or edge-only projection is
 * not positive coverage; leave unresolved cases to the caller's broad rule. */
export function shellAboveOccupiedPatch(
  faces: readonly Face[],
  p: HorizontalPatch,
  floor: number,
): boolean {
  if (![p.x0, p.x1, p.z0, p.z1, floor].every(Number.isSafeInteger) || p.x0 >= p.x1 || p.z0 >= p.z1)
    return false;
  const h = BigInt(floor);
  let occupied = false;
  for (const face of faces) {
    if (
      face.max[0] < p.x0 ||
      face.min[0] > p.x1 ||
      face.max[2] < p.z0 ||
      face.min[2] > p.z1 ||
      (occupied && face.min[1] >= floor)
    )
      continue;
    const part = clippedPatch(face, p);
    if (part.some(([, y, , scale]) => y < h * scale)) return false;
    if (!occupied) occupied = hasProjectedArea(part);
  }
  return occupied;
}

/** @param face - One affine triangle already decoded from the final indexed mesh.
 * @param p - A finite rectangle with strictly positive X and Z extent.
 * @param height - Elevation in the same local half-mm ticks as the triangle.
 * @param relation - Require level support, allow contact at a ceiling, or demand strictly open
 * clearance (e.g. a water triangle touching the underside of a suspended structure is not clear).
 * @returns Whether every point actually intersecting the *closed* rectangle meets the elevation
 * condition. Adjacent slopes sharing only an edge must be tested on that edge, not at unrelated
 * vertices outside the request. A disjoint face vacuously passes. Clip in integer homogeneous
 * coordinates, so a fractional intersection at a strip corner does not acquire an epsilon. */
export function respectsPatchHeight(
  face: Face,
  p: HorizontalPatch,
  height: number,
  relation: "level" | "atMost" | "below",
): boolean {
  if (
    face.max[0] < p.x0 ||
    face.min[0] > p.x1 ||
    face.max[2] < p.z0 ||
    face.min[2] > p.z1 ||
    (relation === "level"
      ? face.min[1] === height && face.max[1] === height
      : relation === "below"
        ? face.max[1] < height
        : face.max[1] <= height)
  )
    return true;
  const poly = clippedPatch(face, p);
  if (!poly.length) return true;
  const h = BigInt(height);
  return poly.every((point) =>
    relation === "level"
      ? point[1] === h * point[3]
      : relation === "below"
        ? point[1] < h * point[3]
        : point[1] <= h * point[3],
  );
}
