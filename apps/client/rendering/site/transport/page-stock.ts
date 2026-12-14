import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { canonicalJson, freezeData, type Vec3 } from "@scenurgy/contracts";
import { sealMeshLayer } from "@scenurgy/generation";
import { frontierSide } from "@scenurgy/settlement-pack/frontier";
import {
  roadStockDigest,
  type RoadStockMember,
} from "@scenurgy/settlement-pack/transport/road-stock";
import type { WorldJournal } from "@scenurgy/world";
import type { RecoveredRoadGroup } from "./source";

// The writer admits at most 32 owners. One v1 reference bearing (the
// largest member) occupies 4,968 draw + 1,128 contact bytes. Cap the
// complete inventory before permitting any copy, digest or native cook.
const capacity = 32;
const memberBytes = 6 * 1024;
export const roadPageBytes = capacity * memberBytes;
const metadata = {
  maxBytes: 4096,
  maxDepth: 5,
  maxNodes: 256,
  maxArrayItems: 32,
  maxObjectFields: 8,
};

/** @param a - Actual v1 typed view. @returns True for its entire non-empty allocation.
 * A view into a transferable pool would keep the entire pool live or
 * silently charge a different amount after detaching. Reject shared,
 * oversized or already transferred buffers before reading any vertices. */
function owned(a: Float32Array | Uint16Array | Uint32Array) {
  return (
    a.byteLength > 0 && a.buffer instanceof ArrayBuffer && a.buffer.byteLength === a.byteLength
  );
}

/** @param member - The original trusted binding with mutable transfer data.
 * @returns Nominal payload charges for independent owner-local v1 streams. */
function charge({ geometry: g, collision: c }: RoadStockMember) {
  if (
    !(g.positions instanceof Float32Array) ||
    !(g.normals instanceof Float32Array) ||
    !(g.indices instanceof Uint16Array) ||
    !(c.positions instanceof Float32Array) ||
    !(c.indices instanceof Uint16Array) ||
    ![g.positions, g.normals, g.indices, c.positions, c.indices].every(owned) ||
    g.mapping.kind !== "triplanar" ||
    "skin" in g ||
    "colors" in g
  )
    return;
  const visual = g.positions.byteLength + g.normals.byteLength + g.indices.byteLength;
  const contact = c.positions.byteLength + c.indices.byteLength;
  if (visual + contact > memberBytes) return;
  const { id, mapping, surfaces } = g;
  canonicalJson({ id, mapping, surfaces }, metadata);
  return { visual, contact };
}

/** @param part - A preflighted original. @returns An independent slice
 * of all five arrays and draw attribution. Nothing entering a Web Crypto
 * await or later a native cook can still alias the incoming transfer. */
function detached(part: RoadStockMember) {
  const { geometry: g, collision: c } = part;
  const { id, mapping, surfaces } = g;
  const geometry: GeometryBatch = Object.freeze({
    ...freezeData(structuredClone({ id, mapping, surfaces })),
    positions: new Float32Array(g.positions),
    normals: new Float32Array(g.normals),
    indices: new Uint16Array(g.indices),
  });
  const collision = {
    positions: new Float32Array(c.positions),
    indices: new Uint16Array(c.indices),
  };
  return { part, geometry, collision };
}

/** @param journal - Current issuing World. @param group - Identity checked
 * by the runtime (never data directly received from a worker).
 * @param maxBytes - Remaining host allowance for both layers.
 * @returns An all-owner snapshot before the first async boundary. */
export function snapshotRoadPage(
  journal: WorldJournal,
  group: RecoveredRoadGroup,
  maxBytes: number,
) {
  const { source, stock } = group;
  if (!stock.length || stock.length > capacity) return;
  const { assets, reservations } = journal.read().occupancy(source.frame, capacity);
  if (reservations.length || assets.length !== stock.length) return;
  const remaining = new Map(assets.map((a) => [a.owner, a]));
  let visualBytes = 0,
    contactBytes = 0;
  for (const part of stock) {
    const row = remaining.get(part.owner);
    if (
      !row ||
      row.frame !== part.frame ||
      part.owner === source.landId ||
      part.owner === source.owner ||
      row.recipe.provider !== part.provider ||
      row.recipe.outputType !== part.outputType ||
      canonicalJson(row.pose) !== canonicalJson(part.pose) ||
      canonicalJson(row.recipe.construction) !== canonicalJson(part.construction) ||
      part.pose.rotation.some((n, k) => n !== (k === 3 ? 1 : 0))
    )
      return;
    remaining.delete(part.owner);
    const bytes = charge(part);
    if (!bytes) return;
    visualBytes += bytes.visual;
    contactBytes += bytes.contact;
    if (visualBytes + contactBytes > maxBytes) return { kind: "BudgetExceeded" as const };
  }
  return { kind: "Copied" as const, visualBytes, contactBytes, rows: stock.map(detached) };
}

/** @param vertices - Privately owned, freshly authenticated XYZ triples.
 * @param pose - Owner translation relative to its signed page. @param radius -
 * Half of the declared block width. @returns False if a point leaves
 * this page, the supported vertical band or exact Float32 placement.
 * Never add the global origin here: it belongs to the host window. */
function place(vertices: Float32Array, pose: Vec3, radius: number) {
  for (let i = 0; i < vertices.length; i++) {
    const axis = i % 3;
    const value = Number(vertices[i]) + Number(pose[axis]);
    vertices[i] = value;
    if (
      vertices[i] !== value ||
      (axis === 1 ? value < -64 || value > 256 : Math.abs(value) > radius)
    )
      return false;
  }
  return true;
}

/** @param group - Still-fenced read authority. @param row - One private copy.
 * @returns Whether both independent layers match the World commitment and
 * permit exactly one reversible page placement. A matching stock digest
 * covers the collider seal as well as the topology, slot and normal seals. */
export async function placeRoadMember(
  group: RecoveredRoadGroup,
  { part, geometry, collision }: ReturnType<typeof detached>,
) {
  const sealed = await sealMeshLayer({ geometry, collision });
  const digest = await roadStockDigest(group.choice, part, part.construction, sealed);
  const radius = (frontierSide * group.source.pitch) / 2;
  return (
    digest === part.construction.roadStock.partDigest &&
    place(geometry.positions, part.pose.position, radius) &&
    place(collision.positions, part.pose.position, radius)
  );
}
