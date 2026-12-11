import { parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { LocalId } from "@scenurgy/contracts";
import type { WorldView } from "@scenurgy/world";
import { occupiedAssetBounds } from "@scenurgy/world";
import { capacity, support } from "./catalog";
import type { FloorCatalog } from "./catalog";
import type { Furnishing, FurnishingOffer } from "./demand";
import type { FloorRect } from "@scenurgy/interior-pack";

/** @param view - Exact immutable revision. @param edition - Installed types and operations.
 * @returns Every live installed piece and all other occupied columns in the floor frame.
 * Foreign bodies and durable reservations constrain placement without becoming selectable stock. */
export function floorInventory(view: WorldView, edition: FloorCatalog) {
  const records = view.occupancy(support.frame, 100);
  const obstacles: FloorRect[] = records.reservations.map((record) => record.bounds);
  const objects = records.assets.flatMap((binding) => {
    const entity = view.entity(binding.owner);
    const type = entity?.types[0];
    if (
      entity &&
      entity.types.length === 1 &&
      entity.id.startsWith("layout:") &&
      edition.stock.some((row) => row.type === type)
    )
      return [entity];
    const { min, max } = occupiedAssetBounds(binding);
    obstacles.push({ min: [min[0], min[2]], max: [max[0], max[2]] });
    return [];
  });
  return { objects, obstacles };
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
