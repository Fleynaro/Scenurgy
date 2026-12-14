import { ContractFault, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { DurableId, LocalId } from "@scenurgy/contracts";
import type { WorldView } from "@scenurgy/world";
import { occupiedAssetBounds } from "@scenurgy/world";
import { capacity, floorContext, support } from "./catalog";
import type { FloorCatalog } from "./catalog";
import type { Furnishing, FurnishingOffer } from "./demand";
import type { FloorRect } from "@scenurgy/interior-pack";

/** Maximum combined frame inventory the host can reconstruct at the next publication. */
export const floorRecordLimit = 100;

/** @param owner - Independently assigned World ID. @returns Its valid floor-local key
 * when this installation could have assigned it. A similar prefix alone grants no access. */
function floorKey(owner: DurableId) {
  if (!owner.startsWith("layout:")) return;
  try {
    return parseLocalId(owner.slice("layout:".length), "");
  } catch (error) {
    if (!(error instanceof ContractFault)) throw error;
    return;
  }
}

/** @param bounds - Conservative XZ column, possibly a thin panel or distant foreign construction.
 * @returns Its overlap with the finite floor. The placement API consumes positive rectangles.
 * A plane or point inside the support therefore occupies a conservative 10 micrometre strip
 * on either side of its coordinate, matching the reference probe's metre-scale tolerance. */
function floorExclusion(bounds: FloorRect): FloorRect[] {
  const span = (i: 0 | 1) => {
    const lo = bounds.min[i],
      hi = bounds.max[i];
    const margin = lo === hi ? 0.00001 : 0;
    return [Math.max(support.min[i], lo - margin), Math.min(support.max[i], hi + margin)] as const;
  };
  const [x0, x1] = span(0),
    [z0, z1] = span(1);
  return x0 < x1 && z0 < z1 ? [{ min: [x0, z0], max: [x1, z1] }] : [];
}

/** @param view - Exact immutable revision. @param edition - Installed types and operations.
 * @returns Every live installed piece and all other occupied columns in the floor frame.
 * Foreign bodies and durable reservations constrain placement without becoming selectable stock. */
export function floorInventory(view: WorldView, edition: FloorCatalog) {
  const records = view.occupancy(support.frame, floorRecordLimit);
  const obstacles: FloorRect[] = records.reservations.flatMap((record) =>
    floorExclusion(record.bounds),
  );
  const objects = records.assets.flatMap((binding) => {
    const entity = view.entity(binding.owner);
    const type = entity?.types[0];
    if (
      entity &&
      entity.types.length === 1 &&
      type &&
      floorKey(entity.id) &&
      edition.stock.some((row) => row.type === type) &&
      binding.recipe.catalog === edition.metadata.lock &&
      edition.metadata.packPin(binding.recipe.provider.split(":")[0] ?? "")?.digest ===
        binding.recipe.packageDigest &&
      edition.metadata
        .providersForType(type, floorContext)
        .some(
          (provider) => provider.id === binding.recipe.provider && provider.outputs?.includes(type),
        )
    )
      return [entity];
    const { min, max } = occupiedAssetBounds(binding);
    obstacles.push(...floorExclusion({ min: [min[0], min[2]], max: [max[0], max[2]] }));
    return [];
  });
  return { objects, obstacles, recordCount: records.reservations.length + records.assets.length };
}

/** @param key - Request-local name preferred for historical compatibility. @param view - Historical
 * identity index, including tombstones. @param used - Names already allocated in this closure.
 * @returns A unique stable owner, or nothing when the bounded namespace was exhausted. */
export function floorOwner(key: LocalId, view: WorldView, used: Set<string>) {
  for (let index = 0; index <= capacity + 1; ++index) {
    const suffix = index ? "." + String(index) : "";
    const local = key.slice(0, 128 - suffix.length) + suffix;
    const owner = parseDurableId("layout:" + local, "");
    if (used.has(owner) || view.entity(owner)) continue;
    used.add(owner);
    return owner;
  }
  return undefined;
}

/** @param rows - One selected identity/provider per requested role.
 * @param retained - Complete remeasured stock graph. @returns The full joined use graph,
 * without renaming a World owner or removing a committed edge. Local request names may shadow
 * any historical request name. Re-key unselected neighbors only inside this trial. */
export function joinStock(rows: readonly Furnishing[], retained: readonly Furnishing[]) {
  if (new Set(rows.map((row) => row.owner)).size !== rows.length) return;
  const selected = new Map(rows.map((row) => [row.owner, row]));
  const keys = new Set(rows.map((row) => row.role));
  const aliases = new Map<LocalId, LocalId>();
  let next = 0;
  for (const old of retained) {
    let key = selected.get(old.owner)?.role;
    if (!key) {
      key = old.role;
      while (keys.has(key)) key = parseLocalId("neighbor." + String(++next), "");
      keys.add(key);
    }
    aliases.set(old.role, key);
  }
  const result: Furnishing[] = [];
  for (const old of retained) {
    const row = selected.get(old.owner),
      role = aliases.get(old.role);
    if (!role) throw Error("Missing measured floor owner");
    const prior = old.station && aliases.get(old.station);
    if (prior && row?.station && prior !== row.station) return;
    const station = prior || row?.station;
    result.push({
      ...old,
      role,
      ...(station && { station }),
      ...(row?.authorizedAway && { authorizedAway: true }),
      ...(row?.hardAway && { hardAway: row.hardAway }),
      ...(row?.station && !prior && { reversed: row.reversed }),
    });
  }
  const already = new Set(retained.map((row) => row.owner));
  result.push(...rows.filter((row) => !already.has(row.owner)));
  return result.length <= capacity ? result : undefined;
}

/** Bounded choices of existing owners and fresh provider domains. Each tuple gets one independent
 * F11 grant. Keeping alternatives that write different identities in separate grants prevents
 * a worker from combining one retained edge with another trial's construction permission. */
export function* identityDomains(
  choices: readonly (readonly (readonly FurnishingOffer[])[])[],
  work: { remaining: number },
  at = 0,
  held: readonly (readonly FurnishingOffer[])[] = [],
): Generator<readonly (readonly FurnishingOffer[])[]> {
  if (at === choices.length) {
    yield held;
    return;
  }
  for (const group of choices[at] ?? []) {
    if (--work.remaining < 0) return;
    const owner = group[0]?.owner;
    if (owner && !held.some((prior) => prior[0]?.owner === owner))
      yield* identityDomains(choices, work, at + 1, [...held, group]);
  }
}
