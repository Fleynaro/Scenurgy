import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Bounds, Context, Instance, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, inBounds } from "../core";
import { expand, touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import { corners, distance, interpolate, occupies, offset, relative } from "./metric";
import type { Sweep } from "./types";
import type { Slot } from "./pockets";
import { privateFenceRectangular } from "./private-fence-stock";

type Foot = readonly [number, number, number];
type Quad = ReturnType<typeof corners>;
type Plan = Readonly<{ points: readonly Foot[]; ends: readonly [Slot, Slot] }>;
const provider = "streetscape.fence";
const clearance = 0.16;

/** @param c - Effective context under the entire lease. @returns Whether
 * automatic, at-grade compact stock may add a fence, not a road or dwelling. */
function suitable(c: Context) {
  return c.region === "russia" && (c.era === undefined || c.era === "modern") &&
    (c.urbanDetail ?? 1) > 0 && (c.urbanRelief ?? 0) === 0;
}

/** @param a - First rectangular ground claim in global metres.
 * @param b - Second oriented claim. @returns Exact overlap including contact;
 * use both rectangle frames, not an axis-aligned box of a diagonal neighbour. */
function overlaps(a: Quad, b: Quad) {
  for (const p of [a, b]) {
    const [origin, right, , back] = p;
    // A truncated reservation cannot prove a separating axis.
    if (!origin || !right || !back) return true;
    for (const q of [right, back]) {
      const dx = q.x - origin.x, dz = q.z - origin.z;
      const scalars = (r: Quad) => r.map(({ x, z }) => (x - origin.x) * dx + (z - origin.z) * dz);
      const [u, v] = [scalars(a), scalars(b)];
      if (Math.max(...u) < Math.min(...v) || Math.max(...v) < Math.min(...u)) return false;
    }
  }
  return true;
}

/** @param lot - Frontage frame, +Z to the street. @param slot - Original
 * fitted front run. @param dir - Outermost post sign. @returns Exact
 * planned post axis, which the native front asset must subsequently prove. */
function endpoint(lot: Parcel, slot: Slot, dir: -1 | 1): XZ | undefined {
  const { survey, bays, pitch, gate } = slot.options[0]?.params ?? {};
  if (survey !== "[]" || gate !== false || typeof bays !== "number" || typeof pitch !== "number") return;
  const p = relative(lot.at, lot.yaw, slot.at);
  return { x: p.x + dir * bays * pitch / 2, z: p.z };
}

/** @param lot - Uncut signed house lot. @param slots - Existing accepted
 * land-use plan. @param neighbours - Uncut competing sites. @param roads -
 * Native road ribbons, not rectangular road bounding boxes. @param input -
 * Owner and authoritative authored masks. @param surface - Existing terrain.
 * @returns A flat, complete single-owner U behind the existing gate. A
 * planting shoulder, second owner, overlapping use or terrain cut is a
 * rejection, never an excuse to move a path, post or neighbouring claim. */
export function privateBoundaryPlan(lot: Parcel, slots: readonly Slot[], neighbours: readonly Parcel[],
  roads: readonly { run: Sweep }[], input: PageInput, surface: Surface): Plan | undefined {
  if (!lot.village || !lot.gateRise || lot.bench || lot.court || lot.exposed || lot.returns.length ||
    !inBounds(input.bounds, lot.at) || !suitable(lot.context) ||
    slots[0]?.id !== lot.id || slots[0]?.options[0]?.classId !== "house" ||
    slots.some(s => s.id === lot.id + ":hedge")) return;
  const west = slots.find(s => s.id === lot.id + ":gate-west");
  const east = slots.find(s => s.id === lot.id + ":gate-east");
  if (!west || !east) return;
  const a = endpoint(lot, west, -1), d = endpoint(lot, east, 1);
  if (!a || !d || Math.abs(a.z - d.z) > 1e-6 || Math.min(-a.x, d.x) < 4) return;
  const rear = -lot.depth / 2 + 0.38;
  const vertices = [a, { x: a.x, z: rear }, { x: d.x, z: rear }, d] as const;
  const points: Foot[] = [];
  const strips: Bounds[] = [];
  for (let side = 0; side < 3; side++) {
    const p = vertices[side], q = vertices[side + 1];
    if (!p || !q) return;
    const span = distance(p, q), width = 2 * clearance;
    const middle = interpolate(p, q, 0.5);
    const loop = corners(offset(lot.at, lot.yaw, middle.x, middle.z), lot.yaw,
      side === 1 ? span + width : width, side === 1 ? width : span + width);
    const bounds = boundsOf(loop);
    if (bounds.min.x < input.bounds.min.x || bounds.min.z < input.bounds.min.z ||
      bounds.max.x >= input.bounds.max.x || bounds.max.z >= input.bounds.max.z ||
      input.protectedLand?.(loop) || input.reservations.some(r => touches(r.bounds, bounds)) ||
      roads.some(({ run }) => touches(run.bounds, bounds) && occupies(loop, run)) ||
      neighbours.some(n => {
        if (n.id === lot.id || !touches(n.bounds, bounds)) return false;
        if (n.parkWalk || n.returns.length || n.courtLink || n.courtAccess || n.quayAccess || n.promenade) return true;
        const reach = n.verge + n.kerbReach;
        return overlaps(loop, corners(offset(n.at, n.yaw, 0, reach / 2), n.yaw,
          Math.max(n.width, n.pavingWidth), n.depth + reach));
      })) return;
    // Full planar contact is checked against the actual terrain triangles,
    // not only the corner heights; a raised verge can cut into a level bay.
    const bearing = surface.bearing?.(loop);
    if (!bearing || Math.max(Math.abs(bearing.min - 5), Math.abs(bearing.max - 5)) > 0.001) return;
    const bays = Math.ceil(span / 3.12);
    if (span / bays < 1 || bays > 9) return;
    for (let k = 0; k <= bays * 3; k++) {
      const m = interpolate(p, q, k / (bays * 3));
      const w = offset(lot.at, lot.yaw, m.x, m.z);
      // Check both faces, so a narrow context or ground claim at a post
      // cannot inherit the house's settings without being locally valid.
      for (const sign of [-1, 0, 1]) {
        const g = offset(w, lot.yaw, side === 1 ? 0 : sign * clearance, side === 1 ? sign * clearance : 0);
        if (!suitable(input.contextAt(g)) || surface.waterAt(g) !== undefined) return;
      }
      if (!(k % 3) && (!side || k > 0)) points.push([m.x, 0, m.z]);
    }
    strips.push(bounds);
  }
  const crop = input.crop;
  if (crop && !strips.some(s => touches(s, crop))) return;
  return { points, ends: [west, east] };
}

/** @param feet - Ordered surveyed post feet in one private lot chart, metres.
 * @returns Contiguous straight runs of at most five bays. Two runs share
 * one endpoint; the previous run owns that post. The live Yard collider
 * uses an oriented rectangle per stock occurrence: covering two sides of
 * a corner with one occurrence would also fill the empty land between
 * them, even though no native rail or post spans that area. Keep every
 * original bay and split at direction changes as well as native capacity. */
export function straightBoundaryCourses(feet: readonly Foot[]): readonly (readonly Foot[])[] {
  const courses: Array<readonly Foot[]> = [];
  let first = 0;
  for (let i = 1; i + 1 < feet.length; i++) {
    const a = feet[i - 1], b = feet[i], c = feet[i + 1];
    if (!a || !b || !c) return [];
    const ux = b[0] - a[0], uz = b[2] - a[2], vx = c[0] - b[0], vz = c[2] - b[2];
    const mag = Math.hypot(ux, uz) * Math.hypot(vx, vz);
    // Use a scale-independent cross-product tolerance on the XZ plan.
    // Even perfectly collinear backtracking is not a continuous course.
    const straight = ux * vx + uz * vz > 0 && Math.abs(ux * vz - uz * vx) <= mag * 1e-8;
    if (straight && i - first < 5) continue;
    courses.push(feet.slice(first, i + 1));
    first = i;
  }
  if (first + 1 < feet.length) courses.push(feet.slice(first));
  return courses;
}

/** @param m - One native material draw. @param posts - Earlier owners of
 * the terminal uprights. @returns All original indices except complete
 * duplicate pier ranges. Unreferenced vertices keep the native UV frame
 * but do not draw or claim a second semantic owner. A straight collision
 * course still meets the preceding owner's physical post at its endpoint. */
export function withoutPosts(m: GalleryMesh, posts: readonly number[]): GalleryMesh | undefined {
  const pieces = m.surfaces;
  if (!pieces?.some(s => posts.some(p => s.part.startsWith("pier." + p + ".")))) return m;
  const keep = pieces.filter(s => !posts.some(p => s.part.startsWith("pier." + p + ".")));
  if (!keep.length) return;
  const indices = new Uint16Array(keep.reduce((total, s) => total + s.indexCount, 0));
  let start = 0;
  const surfaces = keep.map(s => {
    const firstIndex = start;
    indices.set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), start);
    start += s.indexCount;
    return { ...s, firstIndex };
  });
  return { ...m, indices, surfaces };
}

/** @param plan - Surveyed fence axes. @param lot - Common frame.
 * @param home - Actual submitted detached stock. @param height - Fence
 * in metres. @returns Whether all rails clear the low physical envelope,
 * even when the selected house uses more of the lease than its neighbour.
 * The entire low triangle is bounded, not just vertices under its eaves. */
function clearsDwelling(plan: Plan, lot: Parcel, home: Instance, height: number) {
  const origin = relative(lot.at, lot.yaw, home.at);
  let left = Infinity, right = -Infinity, rear = Infinity, front = -Infinity;
  for (const m of home.meshes) {
    const { indices, positions } = m;
    for (let i = 0; i + 2 < indices.length; i += 3) {
      const a = 3 * Number(indices[i]), b = 3 * Number(indices[i + 1]), c = 3 * Number(indices[i + 2]);
      if (Math.min(Number(positions[a + 1]), Number(positions[b + 1]), Number(positions[c + 1])) > height + 0.05)
        continue;
      left = Math.min(left, Number(positions[a]), Number(positions[b]), Number(positions[c]));
      right = Math.max(right, Number(positions[a]), Number(positions[b]), Number(positions[c]));
      rear = Math.min(rear, Number(positions[a + 2]), Number(positions[b + 2]), Number(positions[c + 2]));
      front = Math.max(front, Number(positions[a + 2]), Number(positions[b + 2]), Number(positions[c + 2]));
    }
  }
  if (!Number.isFinite(left + right + rear + front)) return false;
  const footprint: Bounds = { min: { x: origin.x + left, z: origin.z + rear },
    max: { x: origin.x + right, z: origin.z + front } };
  return plan.points.slice(1).every((p, k) => {
    const q = plan.points[k];
    return q && !touches(footprint, expand(boundsOf([{ x: p[0], z: p[2] }, { x: q[0], z: q[2] }]), clearance));
  });
}

/** @param plan - The exact non-overlapping returns and rear. @param lot -
 * Native gate frame. @param home - Built detached residence. @param gate -
 * Built kerb-to-door paving. @param fronts - Both built original front
 * panels; no imagined post takes the weight of a new rail. @param input -
 * Active owner and verified resolver. @returns A complete ordered chain
 * or nothing if any existing bearing or native stock fails.
 */
export async function privateBoundary(plan: Plan, lot: Parcel, home: Instance, gate: Instance,
  fronts: readonly Instance[], input: PageInput): Promise<Instance[]> {
  if (home.id !== lot.id || home.classId !== "house" ||
    gate.id !== lot.id + ":gate-path" || gate.params?.layout !== "gate-path" ||
    gate.params.rise !== lot.gateRise || fronts.length !== 2) return [];
  for (const [k, allowed] of plan.ends.entries()) {
    const front = fronts.find(f => f.id === allowed.id);
    const p = front?.params;
    if (!front || !p || front.providerId !== provider || front.yaw !== lot.yaw ||
      distance(front.at, allowed.at) > 1e-6 || Math.abs(front.at.y - 5) > 0.001 ||
      p.survey !== "[]" || p.gate !== false || p.bays !== allowed.options[0]?.params?.bays ||
      p.pitch !== allowed.options[0]?.params?.pitch || typeof p.bays !== "number" ||
      !front.meshes.some(m => m.surfaces?.some(s => s.part === "pier." + (k === 0 ? 0 : p.bays) + ".post.shaft")))
      return [];
  }
  const style = fronts[0]?.params;
  if (!style || (style.picketStock !== "wood" && style.picketStock !== "metal") || typeof style.height !== "number" ||
    !clearsDwelling(plan, lot, home, style.height)) return [];
  // Native readback includes the Gallery representation selector. A
  // new generation request must pass LOD separately, not as a stock pin.
  const controls = { ...style };
  delete controls.lod;
  const result: Instance[] = [];
  // The existing west/east front piers own the ends. At each straight
  // course split the preceding native stock owns the shared pier.
  const courses = straightBoundaryCourses(plan.points);
  for (const [k, points] of courses.entries()) {
    const crop = input.crop;
    const visible = !crop || points.slice(1).some((p, i) => {
      const q = points[i];
      if (!q) return false;
      const a = offset(lot.at, lot.yaw, p[0], p[2]), b = offset(lot.at, lot.yaw, q[0], q[2]);
      return touches(crop, expand(boundsOf([a, b]), clearance));
    });
    const x = (Math.min(...points.map(p => p[0])) + Math.max(...points.map(p => p[0]))) / 2;
    const z = (Math.min(...points.map(p => p[2])) + Math.max(...points.map(p => p[2]))) / 2;
    const at = offset(lot.at, lot.yaw, x, z);
    const id = lot.id + ":private-boundary:" + String(k);
    const open = style.picketStock === "metal";
    const request = await input.resolve({
      id, classId: "fence", providerId: provider, lod: input.lod, seed: input.map.seed,
      context: input.contextAt(at), ...(input.signal && { signal: input.signal }),
      params: { ...controls, survey: JSON.stringify(points.map(p => [p[0] - x, p[1], p[2] - z])),
        // Lighter secondary boundaries preserve sight and kitchen-garden light;
        // they are real metal bars, not a claim of woven or welded mesh.
        pickets: open ? 10 : 6, fill: open ? 0.13 : 0.57, capRise: 0, trimRings: false },
    });
    if (request.issue) return [];
    const stock = request.asset;
    // A collider assigned to the whole stock would include the omitted
    // posts. This projection relies on native visible rigid courses only.
    if (stock.contact || stock.providerId !== provider || (stock.frontYaw ?? 0) !== 0 ||
      (stock.anchor && (stock.anchor.x || stock.anchor.y || stock.anchor.z)) ||
      stock.meshes.some(m => {
        if (!m.surfaces || m.indices instanceof Uint32Array || m.skin || m.flow) return true;
        let end = 0;
        for (const s of m.surfaces) {
          if (s.firstIndex !== end) return true;
          end += s.indexCount;
        }
        return end !== m.indices.length;
      }))
      return [];
    const stop = k === courses.length - 1;
    const posts = stop ? [0, points.length - 1] : [0];
    const meshes = stock.meshes.map(m => withoutPosts(m, posts)).filter(m => m !== undefined);
    if (!meshes.length) return [];
    if (visible) result.push({ id, classId: "fence", providerId: provider, at: { ...at, y: 5 }, yaw: lot.yaw,
      source: lot.source, context: input.contextAt(at), params: stock.params,
      meshes: input.lod === 2 ? meshes : meshes.map(m => privateFenceRectangular(m, input.lod === 0)) });
  }
  return result;
}
