import type { SurfaceSlot } from "@scenurgy/asset-sdk";
import type { SiteBatch, SitePartRange } from "@scenurgy/settlement-pack";
import { geometryBytes } from "../../../compute/site/packet";
import type { PreparedRoadPage } from "./runtime";

type Member = Pick<PreparedRoadPage["members"][number], "owner" | "geometry" | "slots">;
type RoadOptics = { readonly members: readonly Member[] };
interface Finish {
  readonly material: "stone" | "metal";
  readonly rgb: readonly [number, number, number];
}

// Linear RGB, not encoded UI swatches. Both the wearing course and cast
// structure use rough mineral shading; only steel borrows the metal finish.
// A new transparent or unsupported material needs its own adapter, never
// an invisible draw with a still-present solid (or a guessed opaque alias).
const finishes = new Map<string, Finish>([
  ["roadjoin:paving", { material: "stone", rgb: [0.067, 0.073, 0.081] }],
  ["routeconnect:paving", { material: "stone", rgb: [0.067, 0.073, 0.081] }],
  ["routebridge:concrete", { material: "stone", rgb: [0.28, 0.268, 0.239] }],
  ["roads:Asphalt", { material: "stone", rgb: [0.067, 0.073, 0.081] }],
  ["roads:Concrete", { material: "stone", rgb: [0.31, 0.295, 0.26] }],
  ["site:Concrete", { material: "stone", rgb: [0.31, 0.295, 0.26] }],
  ["site:Grout", { material: "stone", rgb: [0.18, 0.175, 0.16] }],
  ["site:Steel", { material: "metal", rgb: [0.205, 0.224, 0.241] }],
]);

/** @param slot - Sealed contributor slot. @returns A supported opaque
 * optical interpretation. The registered slot chooses the finish; its
 * semantic part, not the slot ID, labels the picking interval. */
function finish(slot: SurfaceSlot) {
  if (slot.optical.kind === "opaque") {
    const result = finishes.get(slot.substance);
    if (result) return result;
  }
  throw Error("Unsupported road finish");
}

interface Run {
  readonly source: Member;
  readonly material: Finish["material"];
  readonly corners: number[];
  readonly vertices: { index: number; finish: Finish }[];
  readonly parts: SitePartRange[];
}

/** @param source - One freshly re-sealed owner in page-local metres.
 * @returns Contiguous material runs preserving every triangle in order.
 * Never weld coincident positions: a sharp rim may carry two normals.
 * Restart the remap at slot boundaries so even a shared vertex cannot
 * leak the wearing-course tint onto the slab or bearing below it. */
function runs(source: Member) {
  const { geometry, owner, slots } = source;
  const output: Run[] = [];
  let cursor = 0;
  for (const range of geometry.surfaces) {
    const slot = slots.find(({ id }) => id === range.slot);
    if (!slot) throw Error("Unregistered road surface slot");
    const paint = finish(slot);
    let run = output.at(-1);
    if (run?.material !== paint.material) {
      run = { source, material: paint.material, corners: [], vertices: [], parts: [] };
      output.push(run);
    }
    const count = range.indexCount;
    if (range.firstIndex !== cursor || count < 3 || count % 3 !== 0)
      throw Error("Unattributed road surface");
    run.parts.push(
      Object.freeze({
        owner,
        part: slot.part,
        firstFace: run.corners.length / 3,
        faceCount: count / 3,
      }),
    );
    const remap = new Map<number, number>();
    for (let i = 0; i < count; i++) {
      const index = geometry.indices[cursor++];
      if (index === undefined) throw Error("Missing road corner");
      let next = remap.get(index);
      if (next === undefined) {
        next = run.vertices.length;
        run.vertices.push({ index, finish: paint });
        remap.set(index, next);
      }
      run.corners.push(next);
    }
  }
  if (cursor !== geometry.indices.length) throw Error("Incomplete road draw");
  return output;
}

/** @param run - Complete bounded draw partition. @returns An independent
 * transfer; no installed mesh can mutate a source or another owner's buffer. */
function draw(run: Run): SiteBatch {
  const { geometry } = run.source;
  const n = run.vertices.length;
  const positions = new Float32Array(3 * n),
    normals = new Float32Array(3 * n),
    colors = new Float32Array(4 * n);
  for (const [i, { index, finish: paint }] of run.vertices.entries()) {
    const k = 3 * index;
    positions.set(geometry.positions.subarray(k, k + 3), i * 3);
    normals.set(geometry.normals.subarray(k, k + 3), i * 3);
    colors.set(paint.rgb, i * 4);
    colors[i * 4 + 3] = 1;
  }
  return Object.freeze({
    positions,
    normals,
    colors,
    indices: Uint16Array.from(run.corners),
    material: run.material,
    parts: Object.freeze(run.parts),
  });
}

/** @param page - Private issued, unbound page. @param available - Remaining
 * bytes after charging both original mesh streams and the source envelope.
 * @returns All display copies or none. Every v1 source fits within 6 KiB;
 * even unwelded it cannot exhaust the 16-bit vertex address space. */
export function roadDraws(page: RoadOptics, available: number) {
  const plan = page.members.flatMap(runs);
  // Even the entire three-MiB host allowance cannot permit an uncharged
  // typed allocation. Use the shared range accounting for the final check.
  const raw = plan.reduce((sum, r) => sum + 40 * r.vertices.length + 2 * r.corners.length, 0);
  if (raw > available) throw Error("Road display exceeds the block allowance");
  const batches = Object.freeze(plan.map(draw));
  const bytes = geometryBytes(batches);
  if (bytes > available) throw Error("Road attribution exceeds the block allowance");
  return { batches, bytes };
}

/** @param page - Still-private, re-sealed page-local SDK draws.
 * @param batches - The exact batch wrappers issued by roadDraws. Parts,
 * materials and ranges are frozen there. The typed streams are not.
 * @returns Whether every unchanged corner, normal and finish still belongs
 * to this page. Re-run only the bounded range mapping; do not allocate a
 * second display buffer or turn the input's own digest into its authority. */
export function roadDrawsCurrent(page: RoadOptics, batches: readonly SiteBatch[]) {
  let offset = 0;
  for (const member of page.members) {
    const { geometry } = member;
    for (const run of runs(member)) {
      const batch = batches[offset++];
      if (
        !batch ||
        batch.material !== run.material ||
        batch.positions.length !== 3 * run.vertices.length ||
        batch.normals.length !== 3 * run.vertices.length ||
        batch.colors.length !== 4 * run.vertices.length ||
        batch.indices.length !== run.corners.length ||
        run.corners.some((corner, i) => corner !== batch.indices[i]) ||
        batch.parts.length !== run.parts.length ||
        run.parts.some((range, i) => {
          const actual = batch.parts[i];
          return (
            !actual ||
            actual.owner !== range.owner ||
            actual.part !== range.part ||
            actual.firstFace !== range.firstFace ||
            actual.faceCount !== range.faceCount
          );
        })
      )
        return false;
      for (const [i, { index, finish: paint }] of run.vertices.entries()) {
        for (const k of [0, 1, 2] as const) {
          if (
            !Object.is(batch.positions[i * 3 + k], geometry.positions[index * 3 + k]) ||
            !Object.is(batch.normals[i * 3 + k], geometry.normals[index * 3 + k]) ||
            !Object.is(batch.colors[i * 4 + k], Math.fround(paint.rgb[k]))
          )
            return false;
        }
        if (batch.colors[i * 4 + 3] !== 1) return false;
      }
    }
  }
  return offset === batches.length;
}
