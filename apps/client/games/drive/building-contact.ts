import { readStockBox } from "@scenurgy/asset-runtime";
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

/** Session-only proof that a surveyed lease lost its walls through admitted
 * subtraction. A partial builder output must still fail closed on first load. */
const remnants = new WeakSet<Instance>();
/** @param item - Original occurrence. @param meshes - Verified surviving batches.
 * @returns A detached occurrence with no mutable reference to pristine contacts. */
export function remnant(item: Instance, meshes: Instance["meshes"]): Instance {
  const next = { ...item, meshes };
  remnants.add(next);
  return next;
}

const deck = new Set([
  "Foundation",
  "Footing",
  "FloorSlab",
  "StairLanding",
  "StairTread",
  "EntryStep",
  "Threshold",
  "Landing",
  "Deck",
  "WingSlab",
  "TerraceDeck",
  "GallerySlab",
  "BridgeDeck",
  "LinkDeck",
  "MarketFloor",
  "CourtSlab",
]);
const barrier = new Set([
  "Partition",
  "ExteriorWall",
  "DoorJamb",
  "DoorLintel",
  "EntranceDoor",
  "WindowPane",
  "Column",
  "Pier",
  "Pedestal",
  "WallPier",
  "Spandrel",
  "DoorFrame",
  "DoorLeaf",
  "DoorPanel",
  "WallPanel",
  "CurtainGlass",
  "FacadePanel",
  "WindowBoard",
  "Balustrade",
  "BalconyDoor",
  "BalconyScreen",
  "NewelPost",
  "GarageGate",
  "GateTrack",
  "MarketColumn",
  "MarketCounter",
  "StallCase",
  "StallScreen",
  "StallFrame",
  "CounterTop",
  "Counter",
  "Billet",
  "Billets",
  "AthleticCladding",
  "GymFacade",
  "CornerPost",
  "GablePost",
  "Lintel",
  "RoofDeck",
  "ElevatorShaft",
  "ElevatorDoor",
  "BalconyPanel",
  "BalconyGlazing",
  "Handrail",
  "ShopJoinery",
]);

/** @param item - Native placement. @param mesh - One finish batch.
 * @param start - First index of the member. @param id - Instance-local key.
 * @returns The same upright stock as the structural solver, in world metres. */
function prism(
  item: Instance,
  mesh: ProjectedMesh,
  start: number,
  id: string,
): GroundBlock | undefined {
  const box = readStockBox(mesh, start);
  if (!box) return;
  const cos = Math.cos(item.yaw),
    sin = Math.sin(item.yaw);
  return {
    ...box,
    id,
    x: item.at.x + box.x * cos + box.z * sin,
    z: item.at.z + box.z * cos - box.x * sin,
    yMin: item.at.y + box.yMin,
    yMax: item.at.y + box.yMax,
    yaw: item.yaw + box.yaw,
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
    access = false,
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
        wall ||=
          role === "ExteriorWall" ||
          role === "WallPier" ||
          role === "WallPanel" ||
          role === "FacadePanel" ||
          role === "MarketColumn" ||
          role === "GymFacade";
        // Open production and exhibition halls can omit all internal
        // partitions. Their portal frame or shutter guides survive the survey.
        access ||=
          role === "Partition" ||
          role === "DoorFrame" ||
          role === "DoorJamb" ||
          role === "GarageGate" ||
          role === "GateTrack" ||
          role === "MarketFloor" ||
          role === "CourtSlab";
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
  return remnants.has(item) || (base && wall && access) ? result : undefined;
}
