import type { Vec3 } from "@scenurgy/contracts";
import { cladPost, readPane, type Pane, readStockBox } from "@scenurgy/asset-runtime";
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
  "StructuralWall",
  "Glazing",
  "FacadeColumn",
  "CanopyColumn",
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

/** @param item - Placed building. @param mesh - Finish batch.
 * @param start - Native leaf offset. @param id - Stable instance key.
 * @returns Broad-phase bounds with the true world triangles attached.
 * Millimetre padding retains axial panes on a cell boundary. */
function curtain(item: Instance, mesh: ProjectedMesh, start: number, id: string): GroundBlock {
  const cos = Math.cos(item.yaw),
    sin = Math.sin(item.yaw);
  const at = ([x, y, z]: Vec3): Vec3 => [
    item.at.x + x * cos + z * sin,
    item.at.y + y,
    item.at.z + z * cos - x * sin,
  ];
  const p = readPane(mesh, start);
  const pane: Pane = [at(p[0]), at(p[1]), at(p[2]), at(p[3]), at(p[4]), at(p[5])];
  const x = pane.map((a) => a[0]),
    y = pane.map((a) => a[1]),
    z = pane.map((a) => a[2]);
  return {
    id,
    pane,
    yaw: 0,
    x: (Math.min(...x) + Math.max(...x)) / 2,
    z: (Math.min(...z) + Math.max(...z)) / 2,
    yMin: Math.min(...y) - 0.001,
    yMax: Math.max(...y) + 0.001,
    halfWidth: (Math.max(...x) - Math.min(...x)) / 2 + 0.001,
    halfLength: (Math.max(...z) - Math.min(...z)) / 2 + 0.001,
  };
}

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
      const substance = range.substance?.split(":")[1] ?? "unknown";
      // A sealed curtain includes both the vision area and the opaque joints.
      // Omitting the narrow cover gives aimed shots a tunnel between panes.
      if (
        role &&
        range.indexCount === 6 &&
        (substance === "glass" || role === "WindowFrame" || role === "Spandrel")
      ) {
        const n = count.get(range.slot) ?? 0;
        count.set(range.slot, n + 1);
        result.push({
          ...curtain(item, mesh, range.firstIndex, memberId(item, range.slot, n)),
          building: item.id,
          part: range.part,
          role,
          stock: substance,
        });
        if (result.length > 16384) throw RangeError("Interior exceeds drive obstacle budget");
        continue;
      }
      if (!role || (!deck.has(role) && !barrier.has(role))) continue;
      // The casing is visual stock around one inscribed collider. Its
      // triangulation must never change pedestrian or projectile access.
      const indices =
        role === "Column" && cladPost(mesh, range.firstIndex, range.indexCount)
          ? 36
          : range.indexCount;
      if (indices % 36) continue;
      for (let j = 0; j < indices; j += 36) {
        const n = count.get(range.slot) ?? 0;
        count.set(range.slot, n + 1);
        const block = prism(item, mesh, range.firstIndex + j, memberId(item, range.slot, n));
        if (!block) continue;
        base ||= deck.has(role) && block.yMin <= item.at.y + 0.001;
        wall ||=
          role === "ExteriorWall" ||
          role === "StructuralWall" ||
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
