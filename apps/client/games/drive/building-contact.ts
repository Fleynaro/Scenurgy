import type { Instance, ProjectedMesh } from "@scenurgy/generation-pack";
import type { GroundBlock } from "./contact";

/** Native stock identity is scoped to an occurrence. Ranges may contain
 * multiple adjacent prisms, for instance four reveals around a single window. */
export interface BuildingBlock extends GroundBlock {
  /** Stable absolute occurrence for removal and streaming. */ readonly building: string;
  /** Semantic owner before finish batching. */ readonly part: string;
  /** Unqualified part type from the builder. */ readonly role: string;
  /** Substance, independent of decorative pigment. */ readonly stock: string;
}

const deck = new Set([
  "Foundation",
  "Footing",
  "FloorSlab",
  "StairLanding",
  "StairTread",
  "Landing",
  "Deck",
  "WingSlab",
  "BridgeDeck",
  "LinkDeck",
]);
const barrier = new Set([
  "Partition",
  "ExteriorWall",
  "DoorJamb",
  "DoorLintel",
  "EntranceDoor",
  "WindowPane",
  "Column",
  "WallPier",
  "Lintel",
  "RoofDeck",
  "ElevatorShaft",
  "ElevatorDoor",
  "BalconyPanel",
  "BalconyGlazing",
  "Handrail",
  "ShopJoinery",
]);

/** @param item - Native occurrence with an opted-in interior.
 * @param mesh - One finish batch. @param start - First index of a six-face member.
 * @param id - Stable instance, slot and member address.
 * @returns Horizontal oriented stock measured from its own face cycle. A
 * pitched rail or sloping stair soffit cannot create a walking plane.
 */
function prism(
  item: Instance,
  mesh: ProjectedMesh,
  start: number,
  id: string,
): GroundBlock | undefined {
  const { indices, positions: p } = mesh;
  // Draft emits the -X side first, with corners 0,4,6,2. The +X side
  // starts at corner 1. This basis recovers the member yaw independently
  // of the parcel's world rotation and without assuming an axis-aligned facade.
  const a = 3 * Number(indices[start]),
    b = 3 * Number(indices[start + 1]),
    c = 3 * Number(indices[start + 5]),
    e = 3 * Number(indices[start + 6]);
  const x = Number(p[a]),
    y = Number(p[a + 1]),
    z = Number(p[a + 2]);
  const dx = Number(p[e]) - x,
    dz = Number(p[e + 2]) - z,
    ux = Number(p[b]) - x,
    uz = Number(p[b + 2]) - z;
  const w = Math.hypot(dx, dz),
    l = Math.hypot(ux, uz),
    h = Number(p[c + 1]) - y;
  if (!Number.isFinite(x + y + z + w + l + h) || Math.min(w, l) <= 0)
    throw RangeError("Invalid building prism");
  // Packed floats may move a corner by a few microns at the end of a long block.
  if (
    h <= 0 ||
    Math.abs(Number(p[c]) - x) + Math.abs(Number(p[c + 2]) - z) > 0.0001 ||
    Math.abs(Number(p[e + 1]) - y) + Math.abs(Number(p[b + 1]) - y) > 0.0001
  )
    return;
  const cx = x + (dx + ux) / 2,
    cz = z + (dz + uz) / 2,
    cos = Math.cos(item.yaw),
    sin = Math.sin(item.yaw);
  return {
    id,
    x: item.at.x + cx * cos + cz * sin,
    z: item.at.z + cz * cos - cx * sin,
    yMin: item.at.y + y,
    yMax: item.at.y + y + h,
    halfWidth: w / 2,
    halfLength: l / 2,
    yaw: item.yaw + Math.atan2(-dz, dx),
  };
}

/** @param item - Placed stock. @param slot - Surface address inside the survey.
 * @param piece - Zero-based box within that slot. @returns Collision and fracture identity. */
export function memberId(item: Pick<Instance, "id">, slot: string, piece: number) {
  return JSON.stringify([item.id, slot, piece]);
}

/** @param item - One streamed building. @returns Complete measured obstacles or
 * no installation if structural evidence is absent. Yield regularly even when
 * most of the shell consists of small decorative details. */
export function* buildingContact(
  item: Instance,
): Generator<undefined, BuildingBlock[] | undefined> {
  if (item.params?.interior !== true) return;
  const result: BuildingBlock[] = [];
  let base = false,
    wall = false,
    room = false,
    budget = 32;
  const count = new Map<string, number>();
  for (const mesh of item.meshes)
    for (const range of mesh.surfaces ?? []) {
      if (!--budget) {
        yield;
        budget = 32;
      }
      const role = range.partType?.split(":")[1];
      if (!role || (!deck.has(role) && !barrier.has(role))) continue;
      if (range.indexCount % 36) continue;
      for (let j = 0; j < range.indexCount; j += 36) {
        const n = count.get(range.slot) ?? 0;
        count.set(range.slot, n + 1);
        const block = prism(item, mesh, range.firstIndex + j, memberId(item, range.slot, n));
        if (!block) continue;
        base ||= deck.has(role) && block.yMin <= item.at.y + 0.001;
        wall ||= role === "ExteriorWall";
        room ||= role === "Partition";
        result.push({
          ...block,
          building: item.id,
          part: range.part,
          role,
          stock: range.substance?.split(":")[1] ?? "unknown",
          ...(deck.has(role) && { walkTread: true }),
        });
        if (result.length > 16384) throw RangeError("Interior exceeds drive obstacle budget");
      }
    }
  return base && wall && room ? result : undefined;
}
