import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import type { WalkUpStrip, WalkUpTread } from "./walk-up-contact";

/** Resolve the known exterior stair inventory, not any group named entrance.
 * Decline before modifying the proxy if the closed, ground-rooted solids or
 * their indexed surface inventory cannot account for the complete approach. */
const stoop = /^street\.front\.b\d+\.f1\.portal\.(stoop|step(\d+))$/;
const platform = /^section([1-9]\d*)\.front\.entry\.(platform|step(\d+))$/;
const walkUpStoop = /^front\.s(\d+)\.f1\.core\.entrance\.(landing|step(\d+))$/;
const rearWalkUpStoop = /^rear\.s(\d+)\.f1\.core\.entrance\.(landing|step(\d+))$/;
const groceryStoop = /^front\.s(\d+)\.f1\.grocery\.tread\.(\d+)$/;
const landingType = "russia:StairLanding",
  treadType = "russia:StairTread";
const eps = 0.0001; // local Float32 packing tolerance, not walker clearance
// Preserve curbs, handrails and offsets beside the steps in the original
// obstruction. The pedestrian capsule still has to clear both new shoulders.
const shoulder = 0.18;
// The standard pedestrian is 1.85 m high. Leave 7 cm of static slack above
// their head at the highest tread, not an open corridor through the floor.
const headroom = 1.92;

type V = [number, number, number];
type Direction = -1 | 1;
/** The proof works in positive outward metres before converting its cut to asset Z. */
type Strip = Omit<WalkUpStrip, "outward" | "lowFront"> & {
  lowFront: number;
  readonly direction: Direction;
  readonly land: WalkUpTread;
  readonly toe: WalkUpTread;
};
type Flight = { direction: Direction; treads: Map<number, WalkUpTread> };
/** @param member - Native unreflected bounds. @param direction - Facade outward normal.
 * @returns The interior-facing edge measured in the outward chart, metres. */
const inwardEdge = (member: WalkUpTread, direction: Direction) =>
  direction > 0 ? member.min[2] : -member.max[2];
/** @param member - Native unreflected bounds. @param direction - Facade outward normal.
 * @returns The furthest edge measured in the outward chart, metres. */
const outwardEdge = (member: WalkUpTread, direction: Direction) =>
  direction > 0 ? member.max[2] : -member.min[2];
/** @param mesh - Installed material batch. @param id - Stable indexed part.
 * @param start - First index. @param end - Exclusive end.
 * @returns Only an upright six-face cuboid with two outward top triangles.
 * In particular, a top decal, sloping member or empty face range is not a step. */
function prism(
  mesh: ProjectedMesh,
  id: string,
  start: number,
  end: number,
): WalkUpTread | undefined {
  if (end - start !== 36) return;
  const { indices, positions } = mesh;
  const min: V = [Infinity, Infinity, Infinity],
    max: V = [-Infinity, -Infinity, -Infinity];
  const vertices: V[] = [];
  for (let k = start; k < end; k++) {
    const i = 3 * Number(indices[k]);
    const v: V = [Number(positions[i]), Number(positions[i + 1]), Number(positions[i + 2])];
    if (!v.every(Number.isFinite)) return;
    vertices.push(v);
    for (const d of [0, 1, 2] as const) {
      min[d] = Math.min(min[d], v[d]);
      max[d] = Math.max(max[d], v[d]);
    }
  }
  if (
    !(Math.abs(min[1]) <= eps && max[1] > eps && max[0] - min[0] >= 1.45 && max[2] - min[2] >= 0.18)
  )
    return;
  const faces = new Uint8Array(6);
  for (let k = 0; k < vertices.length; k += 3) {
    const a = vertices[k],
      b = vertices[k + 1],
      c = vertices[k + 2];
    if (!a || !b || !c) return;
    let face = -1;
    for (const d of [0, 1, 2] as const) {
      const col = [a[d], b[d], c[d]];
      const lo = col.every((v) => Math.abs(v - min[d]) <= eps);
      const hi = col.every((v) => Math.abs(v - max[d]) <= eps);
      if (col.some((v) => Math.abs(v - min[d]) > eps && Math.abs(v - max[d]) > eps)) return;
      if (lo || hi) {
        if (face !== -1) return; // line/point, not a face triangle
        face = 2 * d + Number(hi);
      }
    }
    if (face < 0) return;
    const d = Math.floor(face / 2);
    const u = ((d + 1) % 3) as 0 | 1 | 2,
      v = ((d + 2) % 3) as 0 | 1 | 2;
    const corner = (p: V) =>
      1 << (Number(Math.abs(p[u] - max[u]) <= eps) + 2 * Number(Math.abs(p[v] - max[v]) <= eps));
    const x = corner(a),
      y = corner(b),
      z = corner(c),
      mask = x | y | z;
    if (x === y || y === z || z === x) return;
    if (face === 3 && !((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) > eps))
      return;
    const former = Number(faces[face]);
    if (former) {
      // Both distinct triangles must share the same rectangle diagonal,
      // not merely reuse a triangle or leave a hole along the same edge.
      const diagonal = former & mask;
      if ((former | mask) !== 15 || (diagonal !== 6 && diagonal !== 9) || former === 15) return;
    }
    faces[face] = former | mask;
  }
  return faces.every((value) => value === 15) ? { id, min, max, start, end } : undefined;
}

/** @param item - Closed native Russian apartment. @param masonry - Select the
 * Stalinka stoop vocabulary; otherwise use the Brezhnevka lift-entry inventory.
 * @param retailWalkUp - Optional Khrushchyovka has a separately verified
 * street stair in addition to its residential cores.
 * @param rear - Khrushchyovka residential treads face local -Z; the shop is +Z.
 * @returns Shared support/collision proof, or undefined when incomplete,
 * unnavigable, outside the ordinary range, or occupied by other actual stock. */
export function* verifyStreetWalkUps(
  item: Instance,
  masonry: boolean,
  retailWalkUp = false,
  rear = false,
): Generator<
  undefined,
  | {
      mode: "strips";
      byMesh: ReadonlyMap<ProjectedMesh, readonly WalkUpTread[]>;
      strips: readonly WalkUpStrip[];
    }
  | undefined
> {
  const walkUp = retailWalkUp || rear;
  const sectionCount = Number(item.params?.sections),
    top = Number(item.params?.plinth);
  const targetRise = Number(walkUp ? item.params?.stairRise : masonry ? item.params?.step : item.params?.steps);
  const wall = Number(item.params?.depth) / 2;
  const count = Math.ceil(top / targetRise);
  if (
    !Number.isInteger(sectionCount) ||
    sectionCount < 1 ||
    sectionCount > (walkUp ? 8 : masonry ? 5 : 4) ||
    (walkUp && !(top >= 0.36 && top <= 0.6)) ||
    !(targetRise >= 0.12 && targetRise <= (walkUp ? 0.21 : 0.2) && count >= 2 && count <= 6) ||
    !(wall >= 5 && wall <= 8.5)
  )
    return;

  const flights = new Map<string, Flight>();
  const byMesh = new Map<ProjectedMesh, WalkUpTread[]>();
  let indicesBudget = 0,
    pending = 0;
  for (const mesh of item.meshes) {
    const { indices, surfaces } = mesh;
    if (!surfaces?.length || (indicesBudget += indices.length) > 300_000) return;
    let end = 0;
    for (const { part, partType, firstIndex, indexCount } of surfaces) {
      // Every non-stair index remains a potential obstruction. Fail closed
      // on even a single missing or overlapping material batch range.
      if (
        firstIndex !== end ||
        !Number.isInteger(indexCount) ||
        indexCount < 3 ||
        indexCount % 3 ||
        (end += indexCount) > indices.length
      )
        return;
      if (++pending === 1024) {
        pending = 0;
        yield undefined;
      }
      if (partType !== treadType && partType !== landingType) continue;
      const grocery = retailWalkUp && groceryStoop.exec(part);
      const vocabulary = rear ? rearWalkUpStoop : retailWalkUp ? walkUpStoop : masonry ? stoop : platform;
      const match = grocery || vocabulary.exec(part);
      if (!match || (walkUp ? Number(match[1]) >= sectionCount : !masonry && Number(match[1]) > sectionCount)) return;
      const direction: Direction = rear && !grocery ? -1 : 1;
      const n = Number(match[grocery || masonry ? 2 : 3] ?? 0);
      if ((n === 0) !== (partType === landingType) || n < 0 || n >= count) return;
      const key = part.slice(0, part.lastIndexOf("."));
      let flight = flights.get(key);
      if (!flight) {
        flight = { direction, treads: new Map() };
        flights.set(key, flight);
      }
      if (flight.direction !== direction || flight.treads.has(n)) return;
      const box = prism(mesh, part, firstIndex, end);
      if (
        !box ||
        Math.abs(box.max[1] - top * (1 - n / count)) > eps ||
        inwardEdge(box, direction) < wall - 2 ||
        outwardEdge(box, direction) > wall + 5.3
      )
        return;
      flight.treads.set(n, box);
      const rows = byMesh.get(mesh);
      if (rows) rows.push(box);
      else byMesh.set(mesh, [box]);
    }
    if (end !== indices.length) return;
  }
  if (flights.size !== sectionCount + Number(retailWalkUp) ||
      (retailWalkUp && [...flights.keys()].filter(id => id.endsWith(".grocery.tread")).length !== 1)) return;

  const strips: Strip[] = [];
  for (const [id, { treads, direction }] of flights) {
    const land = treads.get(0);
    if (!land || treads.size !== count || land.max[2] - land.min[2] < 1.1) return;
    let last = land, minX = land.min[0], maxX = land.max[0];
    for (let n = 1; n < count; n++) {
      const next = treads.get(n);
      // Continuous ascent of equal width: a partial, laterally offset or
      // overlapping flight keeps the untouched conservative proxy.
      if (
        !next ||
        Math.abs(outwardEdge(last, direction) - inwardEdge(next, direction)) > eps ||
        (walkUp ? next.min[0] < land.min[0] - eps || next.max[0] > land.max[0] + eps :
          Math.abs(land.min[0] - next.min[0]) > eps || Math.abs(land.max[0] - next.max[0]) > eps) ||
        last.max[1] - next.max[1] > (walkUp ? 0.21 : 0.2) + eps
      )
        return;
      minX = Math.max(minX, next.min[0]);
      maxX = Math.min(maxX, next.max[0]);
      last = next;
    }
    // A porch may be wider than its flight. Open only their common
    // corridor and keep the shop rail in the intact side obstruction.
    if (maxX - minX < 1.45) return;
    strips.push({
      id,
      minX: minX + shoulder,
      maxX: maxX - shoulder,
      lowFront: -Infinity,
      direction,
      cut: top + headroom,
      land,
      toe: last,
    });
  }
  // A single conservative shell partition is shared by both facade banks.
  // Decline overlapping X reservations even if their Z signs are opposite.
  strips.sort((a, b) => a.minX - b.minX);
  for (let n = 1; n < strips.length; n++) {
    if (Number(strips[n - 1]?.land.max[0]) >= Number(strips[n]?.land.min[0]) - eps) return;
  }

  let untilYield = 1024,
    highest = -Infinity;
  for (const mesh of item.meshes) {
    const { positions, indices } = mesh;
    const stairs = byMesh.get(mesh);
    let at = 0;
    for (let k = 0; k < indices.length; k += 3) {
      const row = stairs?.[at];
      if (row && k === row.start) {
        k = row.end - 3;
        at++;
        continue;
      }
      if (--untilYield === 0) {
        untilYield = 1024;
        yield undefined;
      }
      const a = 3 * Number(indices[k]),
        b = 3 * Number(indices[k + 1]),
        c = 3 * Number(indices[k + 2]);
      const ay = Number(positions[a + 1]),
        by = Number(positions[b + 1]),
        cy = Number(positions[c + 1]);
      const y = Math.min(ay, by, cy);
      if (!Number.isFinite(y)) return;
      highest = Math.max(highest, ay, by, cy);
      // Count whole sloped triangles when even their low end intersects
      // the swept head volume. A wide brace or crossing door jamb reduces
      // clearance; it can never be silently discarded.
      if (y > top + headroom) continue;
      const ax = Number(positions[a]),
        bx = Number(positions[b]),
        cx = Number(positions[c]);
      const left = Math.min(ax, bx, cx),
        right = Math.max(ax, bx, cx);
      const az = Number(positions[a + 2]), bz = Number(positions[b + 2]), cz = Number(positions[c + 2]);
      if (!Number.isFinite(left + right + az + bz + cz)) return;
      const front = Math.max(az, bz, cz), back = -Math.min(az, bz, cz);
      for (const strip of strips)
        if (left <= strip.maxX && right >= strip.minX)
          strip.lowFront = Math.max(strip.lowFront, strip.direction > 0 ? front : back);
    }
  }
  if (!(highest > top + headroom)) return;
  for (const { lowFront, land, toe, direction } of strips)
    if (
      !(
        lowFront >= inwardEdge(land, direction) - 0.34 &&
        outwardEdge(land, direction) - lowFront >= 0.68 &&
        outwardEdge(toe, direction) - lowFront >= 0.95
      )
    )
      return;
  return {
    mode: "strips",
    byMesh,
    strips: strips.map(({ id, minX, maxX, lowFront, cut, direction }) => ({
      id, minX, maxX, lowFront: direction * lowFront, cut, ...(direction < 0 && { outward: -1 as const }),
    })),
  };
}
