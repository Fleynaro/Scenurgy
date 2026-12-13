import type { Vec3 } from "@scenurgy/contracts";
import { covers } from "@scenurgy/generation/routes/coverage";
import type { Face, RouteMesh } from "@scenurgy/generation/routes/mesh";
import { obstructs } from "@scenurgy/generation/routes/mesh";
import { literalScale, literalTick } from "@scenurgy/settlement-pack/transport/literal-exact";
import { siteRangeBehavior, type SiteGeometry } from "@scenurgy/settlement-pack";

/** Orthogonal integer frame derived from the exact signed promenade chart.
 * Using the unnormalised basis retains exact axis operations on Float32
 * geometry. Query rectangles round outward; source faces are never snapped. */
export interface WalkChart {
  readonly tangent: readonly [number, number];
  /** Metres in each chart axis converted to the common integral unit. */
  readonly scale: number;
}
export type Triangle = readonly [Vec3, Vec3, Vec3];
export interface Rectangle {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}
const cap = 256;

/** @param chart - Exact unnormalised horizontal axes. @param p - Actual packed point.
 * @returns Exact rotated integral coordinates, including the unrotated elevation. */
function frame(chart: WalkChart, p: Vec3): Vec3 | undefined {
  const x = literalTick(p[0]),
    y = literalTick(p[1]),
    z = literalTick(p[2]);
  if (x === undefined || y === undefined || z === undefined) return;
  const [a, b] = chart.tangent;
  const terms = [a * x, b * z, -b * x, a * z] as const;
  if (!terms.every(Number.isSafeInteger)) return;
  const u = terms[0] + terms[1],
    v = terms[2] + terms[3];
  // All downstream integer coordinate differences also remain safe.
  return [u, v].every((n) => Number.isSafeInteger(n) && Math.abs(n) < 2 ** 52)
    ? [u, y, v]
    : undefined;
}

/** @param mesh - One actual indexed transfer. @param i - First triangle index position.
 * @returns The three verified finite source positions, with no vertex substitution. */
function triangle(mesh: RouteMesh, i: number): Triangle | undefined {
  const vertex = (j: number): Vec3 | undefined => {
    const k = mesh.indices[j];
    if (k === undefined || 3 * k + 2 >= mesh.positions.length) return;
    const p = [
      Number(mesh.positions[3 * k]),
      Number(mesh.positions[3 * k + 1]),
      Number(mesh.positions[3 * k + 2]),
    ] as const;
    return p.every(Number.isFinite) ? p : undefined;
  };
  const a = vertex(i),
    b = vertex(i + 1),
    c = vertex(i + 2);
  return a && b && c ? [a, b, c] : undefined;
}

/** @param tri - Exact packed triangle. @returns A cyclic, winding-preserving equality key. */
function faceKey(tri: Triangle) {
  const [a, b, c] = tri.map((p) => p.join(","));
  return [
    [a, b, c],
    [b, c, a],
    [c, a, b],
  ]
    .map((r) => r.join(";"))
    .sort()[0];
}

/** @param geometry - Full physical page observation. @param run - Actual signed walk band prefix.
 * @returns Only its explicitly attributed, solid walk triangles, not lane, flare or landing faces.
 * A missing or unexpectedly duplicated face never attests to bearing. */
export function walkBand(geometry: SiteGeometry, run: string | readonly string[]) {
  const wanted = typeof run === "string" ? [run] : run;
  const rows: Triangle[] = [],
    names = new Set<string>();
  for (const batch of geometry.batches)
    for (const part of batch.parts) {
      if (!wanted.some((tag) => part.part === tag || part.part.startsWith(tag + "."))) continue;
      if (
        part.owner !== null ||
        !siteRangeBehavior(batch, part).solid ||
        rows.length + part.faceCount > cap
      )
        return;
      for (let i = 3 * part.firstFace; i < 3 * (part.firstFace + part.faceCount); i += 3) {
        const found = triangle(batch, i),
          key = found && faceKey(found);
        if (!found || !key || names.has(key)) return;
        rows.push(found);
        names.add(key);
      }
    }
  return rows.length ? { rows, keys: names } : undefined;
}

/** @param contact - Actual independently prepared native ground stream. @param expected - Visible
 * triangles of the nominated structural band. @returns The matching native faces in its own order.
 * A missing physical face or flipped winding is no longer a usable bearing. */
export function matchingWalkContact(contact: RouteMesh, expected: ReadonlySet<string>) {
  const pending = new Set(expected),
    found: Triangle[] = [];
  if (contact.indices.length % 3 || contact.indices.length > 500_000) return;
  for (let i = 0; i < contact.indices.length && pending.size; i += 3) {
    const p = triangle(contact, i),
      key = p && faceKey(p);
    if (p && key && pending.delete(key)) found.push(p);
  }
  return !pending.size ? found : undefined;
}

/** @param chart - Exact plane chart. @param source - Actual indexed triangle.
 * @returns Exact bounds and winding. The local normal is used only for its sign;
 * all support/intersection clipping remains integer geometry. */
function project(chart: WalkChart, source: Triangle): Face | undefined {
  const [a, b, c] = source.map((p) => frame(chart, p));
  if (!a || !b || !c) return;
  const axis = (fn: (...n: number[]) => number): Vec3 => [
    fn(a[0], b[0], c[0]),
    fn(a[1], b[1], c[1]),
    fn(a[2], b[2], c[2]),
  ];
  const up = BigInt(b[2] - a[2]) * BigInt(c[0] - a[0]) - BigInt(b[0] - a[0]) * BigInt(c[2] - a[2]);
  return {
    points: [a, b, c],
    min: axis(Math.min),
    max: axis(Math.max),
    normal: [0, up > 0n ? 1 : up < 0n ? -1 : 0, 0],
  };
}

/** @param source - Actual upward support. @param chart - Signed exact chart.
 * @returns Its independently indexed planar envelope, with not even a small grade guessed. */
export function bandFrame(source: readonly Triangle[], chart: WalkChart) {
  if (!source.length || source.length > cap) return;
  const faces: Face[] = [];
  let x0 = Infinity,
    x1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  const plane = literalTick(source[0]?.[0][1] ?? NaN);
  if (plane === undefined) return;
  for (const tri of source) {
    const f = project(chart, tri);
    if (!f || f.min[1] !== plane || f.max[1] !== plane || f.normal[1] !== 1) return;
    x0 = Math.min(x0, f.min[0]);
    x1 = Math.max(x1, f.max[0]);
    z0 = Math.min(z0, f.min[2]);
    z1 = Math.max(z1, f.max[2]);
    faces.push(f);
  }
  return { faces, x0, x1, z0, z1, plane };
}

/** @param band - Independently indexed walk facets. @param x0 - First chart section.
 * @param x1 - Last section. @param sign - Whether the outside is increasing in this chart.
 * @returns The innermost measured outside cut across the proposed longitudinal span.
 * Station/page clipping turns the extreme vertex into an unusable corner. Conservative
 * exact rounding identifies a candidate edge; the independent whole-area predicate still
 * rejects a gap, interior crossing of edge envelopes, or an obstructed butt join. */
export function outerEdge(
  band: NonNullable<ReturnType<typeof bandFrame>>,
  x0: number,
  x1: number,
  sign: number,
) {
  if (x0 < band.x0 || x1 > band.x1 || x0 >= x1) return;
  const cuts = new Set<number>([x0, x1]);
  for (const { points } of band.faces)
    for (const p of points) if (p[0] > x0 && p[0] < x1) cuts.add(p[0]);
  let inward = sign > 0 ? Infinity : -Infinity;
  for (const x of cuts) {
    let out = sign > 0 ? -Infinity : Infinity;
    for (const {
      points: [a, b, c],
    } of band.faces)
      for (const [p, q] of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        const [l, r] = p[0] < q[0] ? [p, q] : [q, p];
        if (x < l[0] || x > r[0]) continue;
        if (l[0] === r[0]) {
          out = sign > 0 ? Math.max(out, l[2], r[2]) : Math.min(out, l[2], r[2]);
          continue;
        }
        const n = BigInt(l[2]) * BigInt(r[0] - x) + BigInt(r[2]) * BigInt(x - l[0]);
        const d = BigInt(r[0] - l[0]);
        const nearest = n / d;
        const tick =
          n % d === 0n
            ? nearest
            : sign > 0 && n < 0n
              ? nearest - 1n
              : sign < 0 && n > 0n
                ? nearest + 1n
                : nearest;
        const exact = Number(tick);
        out = sign > 0 ? Math.max(out, exact) : Math.min(out, exact);
      }
    if (!Number.isSafeInteger(out)) return;
    inward = sign > 0 ? Math.min(inward, out) : Math.max(inward, out);
  }
  return inward;
}

/** @param band - Independently read support. @param box - Outward-rounded footprint.
 * @returns Exact closed-area coverage, not a count, a point or a bounding-box test. */
export function covered(band: NonNullable<ReturnType<typeof bandFrame>>, box: Rectangle) {
  return (
    covers(band.faces, {
      normal: 1,
      sign: 1,
      plane: band.plane,
      u: 0,
      v: 2,
      u0: box.x0,
      u1: box.x1,
      v0: box.z0,
      v1: box.z1,
    }) === "Covered"
  );
}

/** @param source - Real near, far or native stream. @param chart - Same bounded chart.
 * @param box - Full occupied/clearance volume footprint. @param base - Original exact pavement.
 * @param high - Top of demanded clearance, integer ticks. @param signal - Bounded native scan.
 * @returns No intruding actual triangle, including tilted and non-ground bodies. */
export function emptySpace(
  source: readonly RouteMesh[],
  chart: WalkChart,
  box: Rectangle,
  base: number,
  high: number,
  signal: AbortSignal,
) {
  const [a, b] = chart.tangent;
  // Cheap binary64 broad phase rejects only strict disjoint geometry with an
  // extra chart tick. Final intersection uses both exact projected boundaries.
  const inv = (u: number, v: number) =>
    [
      (a * u - b * v) / (a * a + b * b) / literalScale,
      (b * u + a * v) / (a * a + b * b) / literalScale,
    ] as const;
  const corners = [
    inv(box.x0, box.z0),
    inv(box.x0, box.z1),
    inv(box.x1, box.z0),
    inv(box.x1, box.z1),
  ];
  const left = Math.min(...corners.map((p) => p[0])) - 1e-6,
    right = Math.max(...corners.map((p) => p[0])) + 1e-6;
  const front = Math.min(...corners.map((p) => p[1])) - 1e-6,
    back = Math.max(...corners.map((p) => p[1])) + 1e-6;
  const y0 = base / literalScale,
    y1 = high / literalScale;
  let checked = 0,
    probes = 0;
  for (const mesh of source) {
    if (!mesh.indices.length || mesh.indices.length % 3) return false;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      if (++probes > 450_000) return false;
      if (probes % 2048 === 0) signal.throwIfAborted();
      const tri = triangle(mesh, i);
      if (!tri) return false;
      if (
        tri.every((p) => p[1] <= y0) ||
        tri.every((p) => p[1] >= y1) ||
        tri.every((p) => p[0] < left) ||
        tri.every((p) => p[0] > right) ||
        tri.every((p) => p[2] < front) ||
        tri.every((p) => p[2] > back)
      )
        continue;
      const face = project(chart, tri);
      if (
        !face ||
        ++checked > 512 ||
        obstructs(face, {
          min: [box.x0, base, box.z0],
          max: [box.x1, high, box.z1],
          omitUpperX: false,
        })
      )
        return false;
    }
  }
  return true;
}

/** @param geometry - One actual attributed exterior page. @param chart - Approved street frame.
 * @param box - Extra sign-disciplined verge, already disjoint from the walks.
 * @param signal - Shared read lifetime. @returns Exactly flat dry earth over the
 * entire rectangle; dry "ground" only, never bank, water, rocks, or paved decals.
 * A sloped or partial verge requests another actual preparation, not a guessed foot datum. */
export function earthBearing(
  geometry: SiteGeometry,
  chart: WalkChart,
  box: Rectangle,
  signal: AbortSignal,
) {
  const atPlane = new Map<number, { faces: Face[]; keys: Set<string> }>();
  let inspected = 0,
    cropped = 0;
  for (const batch of geometry.batches)
    for (const run of batch.parts) {
      if (run.part !== "ground" || run.owner !== null || !siteRangeBehavior(batch, run).solid)
        continue;
      for (let i = run.firstFace * 3; i < (run.firstFace + run.faceCount) * 3; i += 3) {
        if (++inspected > 200_000) return;
        if (inspected % 2048 === 0) signal.throwIfAborted();
        const tri = triangle(batch, i);
        // Natural terrain can be sloped. Only exact common facets can
        // carry this first version's immutable horizontal native feet.
        if (!tri || tri[0][1] !== tri[1][1] || tri[0][1] !== tri[2][1]) continue;
        const face = project(chart, tri);
        if (
          !face ||
          face.normal[1] !== 1 ||
          face.max[0] <= box.x0 ||
          face.min[0] >= box.x1 ||
          face.max[2] <= box.z0 ||
          face.min[2] >= box.z1
        )
          continue;
        if (++cropped > cap) return;
        const plane = face.min[1],
          key = faceKey(tri);
        if (!key) return;
        let group = atPlane.get(plane);
        if (!group) atPlane.set(plane, (group = { faces: [], keys: new Set() }));
        if (group.keys.has(key)) return;
        group.keys.add(key);
        group.faces.push(face);
      }
    }
  const matches = [...atPlane].flatMap(([plane, { faces, keys }]) =>
    covered({ faces, plane, ...box }, box) ? [{ plane, keys }] : [],
  );
  if (matches.length !== 1) return;
  return matches[0];
}
