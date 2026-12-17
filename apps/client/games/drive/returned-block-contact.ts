import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";

const wings = ["street", "corner", "wing"] as const;
type Wing = (typeof wings)[number];
const axes = [0, 1, 2] as const;
type Vec = [number, number, number];
type Volume = { min: Vec; max: Vec };
type ReturnedBlock = Readonly<Record<Wing, Volume>>;
const eps = 0.00012; // local Float32 meshes, not a physical clearance
const near = (a: number, b: number) => Math.abs(a - b) <= eps;
const volume = (): Volume => ({ min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] });
const grow = (box: Volume, p: Float32Array, i: number) => {
  for (const d of axes) {
    const v = Number(p[i + d]);
    box.min[d] = Math.min(box.min[d], v);
    box.max[d] = Math.max(box.max[d], v);
  }
};

const checked = new WeakMap<Instance["meshes"], { hand: "left" | "right"; proof: ReturnedBlock | null }>();

/** One indexed, closed native foundation. Repeated, missing or cut triangles
 * cannot certify a navigable alcove under a falsely named material range. */
function foundation(mesh: ProjectedMesh, first: number, last: number): Volume | undefined {
  if (last - first !== 36) return;
  const { indices, positions } = mesh;
  const box = volume();
  for (let k = first; k < last; k++) grow(box, positions, 3 * Number(indices[k]));
  if (!axes.every(d => Number.isFinite(box.min[d] + box.max[d]) && box.max[d] - box.min[d] > eps) ||
      !near(box.min[1], 0) || box.max[1] > 1.2) return;
  const faces = new Uint8Array(6);
  for (let k = first; k < last; k += 3) {
    const points = [0, 1, 2].map(n => 3 * Number(indices[k + n]));
    const bits = points.map(i => axes.reduce<number>((v, d) => {
      const t = Number(positions[i + d]);
      return near(t, box.min[d]) ? v : near(t, box.max[d]) ? v | (1 << d) : v | 8;
    }, 0));
    if (bits.some(v => v > 7) || new Set(bits).size !== 3) return;
    const axis = axes.find(d => bits.every(v => (v & (1 << d)) === (bits[0]! & (1 << d))));
    if (axis === undefined) return;
    const other = axes.filter(d => d !== axis);
    const face = 2 * axis + ((bits[0]! >> axis) & 1);
    const mask = bits.reduce<number>((a, v) =>
      a | (1 << (((v >> other[0]!) & 1) + 2 * ((v >> other[1]!) & 1))), 0);
    const prev = Number(faces[face]);
    if (prev && ((prev | mask) !== 15 || (prev & mask) !== 6 && (prev & mask) !== 9)) return;
    faces[face] = prev | mask;
  }
  return faces.every(v => v === 15) ? box : undefined;
}

function* survey(item: Instance, hand: "left" | "right"): Generator<undefined, ReturnedBlock | undefined> {
  const box = { street: volume(), corner: volume(), wing: volume() };
  const pads: Partial<Record<Wing, Volume>> = {};
  const cores = new Set<Wing>();
  let budget = 0, pending = 3072;
  for (const mesh of item.meshes) {
    const { indices, positions, surfaces } = mesh;
    if (!surfaces?.length || positions.length % 3 || (budget += indices.length) > 300_000) return;
    let at = 0;
    for (const { part, partType, firstIndex, indexCount } of surfaces) {
      const root = wings.find(w => part.startsWith(w + "."));
      if (!root || at !== firstIndex || !Number.isInteger(indexCount) ||
          indexCount < 3 || indexCount % 3 || at + indexCount > indices.length) return;
      const end = at + indexCount;
      for (; at < end; at++) {
        const i = 3 * Number(indices[at]);
        if (!Number.isInteger(i) || i < 0 || i + 2 >= positions.length) return;
        grow(box[root], positions, i);
        if (--pending === 0) {
          pending = 3072;
          yield undefined;
        }
      }
      if (part === root + ".base") {
        if (pads[root] || partType !== "russia:Foundation") return;
        const pad = foundation(mesh, firstIndex, end);
        if (!pad) return;
        pads[root] = pad;
      } else if (part === root + ".core" && partType === "russia:ExteriorWall") cores.add(root);
    }
    if (at !== indices.length) return;
  }
  const { street, corner, wing } = pads;
  if (!street || !corner || !wing || cores.size !== 3 ||
      !wings.every(w => axes.every(d => Number.isFinite(box[w].min[d] + box[w].max[d])) &&
        box[w].max[1] - pads[w]!.max[1] > 1.8)) return;
  // Three adjoining rectangular foundations form a closed street bar with
  // a rear return on the signed hand. Preserve their full built envelopes
  // (including the facade projections), not the space between the bars.
  if (!near(street.min[2], corner.min[2]) || !near(street.max[2], corner.max[2]) ||
      !near(street.max[1], corner.max[1]) || !near(corner.max[1], wing.max[1]) ||
      !near(wing.min[0], corner.min[0]) || !near(wing.max[0], corner.max[0]) ||
      !near(wing.max[2], corner.min[2]) || wing.max[2] - wing.min[2] < 2 ||
      !(hand === "left" ? near(corner.max[0], street.min[0]) : near(corner.min[0], street.max[0]))) return;
  return box;
}

/** @param item - Complete inferred Russian masonry street parcel.
 * @returns Bounded checkpoints and a per-wing occupied volume. Authored
 * pins, straight bodies and unrecognised/projected meshes keep the old
 * conservative proxy. This creates no public motor lane or render geometry. */
export function* returnedBlockContact(item: Instance): Generator<undefined, ReturnedBlock | undefined> {
  const hand = item.params?.corner;
  if (item.classId !== "apartment" || item.providerId !== "russia.stalinka" || item.contact ||
      !item.id.startsWith('["streets",') || !item.id.includes(',"parcel",') ||
      (hand !== "left" && hand !== "right") || !(Number(item.params?.wingBays) > 0)) return;
  const cached = checked.get(item.meshes);
  if (cached?.hand === hand) return cached.proof ?? undefined;
  const proof = yield* survey(item, hand);
  checked.set(item.meshes, { hand, proof: proof ?? null });
  return proof;
}
