import {
  sitePathLiftM,
  sitePedestrian,
  type SiteBatch,
  type SiteGeometry,
  type SiteItem,
} from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import { datum, serviceFloor, storey } from "./plan";

export const tolerance = 0.00003;
export const radius =
  sitePedestrian.radius + sitePedestrian.skinMetres + sitePedestrian.lateralMarginM;
type Section = { from: number; to: number; low: number; high: number };

/** @param batch - Independent packed draw, no authoring graph.
 * @param i - Index offset. @returns The indexed vertex or a refusal. */
export function point(batch: SiteBatch, i: number): Vec3 {
  const k = batch.indices[i];
  if (k === undefined) throw RangeError("Absent Levels corner");
  const x = batch.positions[3 * k],
    y = batch.positions[3 * k + 1],
    z = batch.positions[3 * k + 2];
  if (x === undefined || y === undefined || z === undefined || !Number.isFinite(x + y + z))
    throw RangeError("Absent Levels point");
  return [x, y, z];
}

/** @param x - Probe in local metres. @param tri - Walk triangle.
 * @returns Its actual intersection with X=x, not the triangle's bounding
 * box. Proving each individual span catches missing half-quads at seams. */
export function cut(x: number, tri: Vec3[]): Section | undefined {
  let from = Infinity,
    to = -Infinity,
    low = Infinity,
    high = -Infinity;
  for (let i = 0; i < 3; i++) {
    const a = tri[i],
      b = tri[(i + 1) % 3];
    if (!a || !b || x < Math.min(a[0], b[0]) || x > Math.max(a[0], b[0]) || a[0] === b[0]) continue;
    const t = (x - a[0]) / (b[0] - a[0]);
    const z = a[2] + t * (b[2] - a[2]),
      y = a[1] + t * (b[1] - a[1]);
    from = Math.min(from, z);
    to = Math.max(to, z);
    low = Math.min(low, y);
    high = Math.max(high, y);
  }
  return to - from > tolerance ? { from, to, low, high } : undefined;
}

/** @param extended - Require a connected additional room beyond the furnishing bay.
 * @param item - Hard placement and storey claims. @param mesh - One physical LOD.
 * @param arrival - Exact landing at the end of the street-to-floor route.
 * @param pitch - Exact storey height, independent of the delivered triangles.
 * @param relay - Optional second flight's chamber centres. They identify
 * a disjoint clearance strip but supply no floors or collision evidence.
 * @returns Evidence from real triangle spans along the through aisle. Blocker
 * bounds are deliberately conservative. An extra partition, absent tread,
 * unreachable upper floor or a changed sill cannot be accepted by slot count. */
export function verifyWing(
  extended: boolean,
  item: SiteItem,
  mesh: SiteGeometry,
  arrival = "rear",
  pitch = storey,
  relay?: { x: number; from: number; to: number; rise?: number },
): boolean {
  const { min, max } = mesh.bounds;
  const width = mesh.coverage.cellSize * item.width,
    end = (mesh.coverage.cellSize * item.depth) / 2;
  if (
    mesh.owners.length !== 1 ||
    mesh.owners[0]?.id !== item.id ||
    Math.max(-min[0], max[0]) > width / 2 + tolerance ||
    min[2] < -end - tolerance ||
    Math.abs(max[2] - end) > tolerance ||
    Math.abs(min[1]) > tolerance ||
    max[1] > 9 + (relay ? (relay.rise ?? pitch) : 0) ||
    (relay !== undefined &&
      (item.floors !== 3 || relay.from >= relay.to || Math.abs(relay.x) < 2 * radius))
  )
    return false;
  const firstArrival = relay ? 1 : item.floors - 1;
  const stations = (axis: number, upper: boolean) =>
    [-radius, 0, radius].map((offset) => ({
      x: axis + offset,
      upper,
      walls: [] as Section[],
      floor: [] as Section[],
    }));
  const rays = stations(0, false);
  if (relay) rays.push(...stations(relay.x, true));
  let start = 0,
    service = 0,
    rear = 0,
    risers = 0;
  for (const batch of mesh.batches)
    for (const range of batch.parts) {
      const { part, firstFace, faceCount } = range;
      const floor =
        part.endsWith(".floor.deck") ||
        part.endsWith(".tread.deck") ||
        part === "link.entry.approach";
      if (part === serviceFloor) service += faceCount;
      if (part.endsWith(".riser.rib")) risers += faceCount;
      for (let face = firstFace; face < firstFace + faceCount; face++) {
        const i = face * 3;
        const a = point(batch, i),
          b = point(batch, i + 1),
          c = point(batch, i + 2);
        if (part === "cell." + arrival + ".floor.deck") {
          // The native room fan's first vertex is its physical centre.
          start = a[2];
          rear++;
          if (Math.abs(a[1] - (datum + pitch * firstArrival)) > tolerance) return false;
        }
        const left = Math.min(a[0], b[0], c[0]),
          right = Math.max(a[0], b[0], c[0]);
        if (
          (left > radius || right < -radius) &&
          (!relay || left > relay.x + radius || right < relay.x - radius)
        )
          continue;
        const low = Math.min(a[1], b[1], c[1]),
          high = Math.max(a[1], b[1], c[1]);
        if (floor) {
          for (const ray of rays) {
            const span = cut(ray.x, [a, b, c]);
            if (span) ray.floor.push(span);
          }
        } else if (high > datum + tolerance) {
          const from = Math.min(a[2], b[2], c[2]),
            to = Math.max(a[2], b[2], c[2]);
          for (const ray of rays)
            if (left <= ray.x && right >= ray.x) ray.walls.push({ from, to, low, high });
        }
      }
    }
  if (
    service !== 2 ||
    extended !== rear > 0 ||
    (extended && start >= 0) ||
    (item.floors > 1
      ? risers < (item.floors - 1) * 2 * Math.ceil(pitch / sitePedestrian.stepMetres)
      : risers !== 0)
  )
    return false;
  for (const { floor, walls, upper } of rays) {
    floor.sort((a, b) => a.from - b.from || a.to - b.to);
    // The upper interval ends *inside* its independently measured
    // approach room. Its own fan must reach the centre; do not take
    // that witness from the street aisle in the neighbouring column.
    const second = upper ? relay : undefined;
    const stop = second?.to ?? end;
    let z = second?.from ?? start,
      y = datum + (second ? pitch + (second.rise ?? pitch) : pitch * firstArrival);
    for (const f of floor) {
      if (f.to <= z + tolerance) continue;
      if (second && z >= stop - tolerance) break;
      const until = second ? Math.min(f.to, stop) : f.to;
      if (
        f.from > z + tolerance ||
        Math.abs(y - f.high) > sitePedestrian.stepMetres + tolerance ||
        f.high - f.low > sitePedestrian.maxGrade * (f.to - f.from) + tolerance
      )
        return false;
      // The transfer rises toward -Z. Permit only the actual step at a
      // discontinuity. Never infer clear headroom from the building height.
      for (const wall of walls)
        if (
          wall.to >= z &&
          wall.from <= until &&
          wall.high > f.high + sitePedestrian.stepMetres + tolerance &&
          wall.low < f.low + sitePedestrian.height + sitePedestrian.skinMetres
        )
          return false;
      z = until;
      y = f.low;
    }
    if (
      Math.abs(z - stop) > tolerance ||
      Math.abs(y - (second ? datum + pitch : sitePathLiftM)) > tolerance
    )
      return false;
  }
  return true;
}
