import {
  canonicalHash,
  canonicalJson,
  freezeData,
  GenerationGateway,
  loadCatalog,
  parseDurableId,
  parseLocalId,
} from "@scenurgy/contracts";
import type {
  Catalog,
  GenerationAuthority,
  GenerationDraft,
  PackPin,
  SymbolDefinition,
} from "@scenurgy/contracts";
import {
  floorPolicy as p,
  floorRules,
  floorGoals,
  goalSymbols,
  historicalPolicy,
  functionalInteriorManifest,
  interiorManifest,
  layoutSymbols,
} from "@scenurgy/interior-pack";
import type { WorldGenesis } from "@scenurgy/world";

/** One finite flat-floor observation shared by public generation and independent readback. */
export const support = freezeData({
  frame: parseDurableId("layout:floor", ""),
  min: [-4, -4],
  max: [4, 4],
  height: 0,
} as const);
export const floorContext = freezeData({
  setting: p.setting,
  continuity: parseDurableId("layout:local", ""),
});
export const roomScope = freezeData({
  frame: support.frame,
  min: [-4, 0, -4],
  max: [4, 3, 4],
} as const);
export const capacity = 8;

/** @param head - Independently selected writer and lock. @returns Host-owned admission envelope. */
export function floorAuthority(head: WorldGenesis): GenerationAuthority {
  return {
    world: head.world,
    timeline: head.timeline,
    seed: head.seed,
    catalogId: head.catalog,
    context: floorContext,
    scope: roomScope,
    allowPartial: false,
    // Local requirements may narrow fresh stock. They cannot authorize any World writes.
    allowLocalRules: true,
    replaceableEffects: [{ rule: p.useRule, effect: "orientation" }],
  };
}

/** Trusted application input. An extension may depend on the exact interior interface pin. */
export interface FloorManifest {
  readonly namespace: string;
  readonly version: string;
  readonly schemaVersion: number;
  readonly dependencies: readonly PackPin[];
  readonly symbols: readonly SymbolDefinition[];
}

/** @param manifest - Trusted installed data. @returns Exact bytes and the digest to send to a worker. */
async function entry(manifest: FloorManifest) {
  const text = canonicalJson(manifest);
  const pin: PackPin = {
    namespace: manifest.namespace,
    version: manifest.version,
    digest: await canonicalHash(manifest),
  };
  return { text, pin };
}

/** @param extensions - Host-selected contributions to the same stock interfaces.
 * @param historical - Reproduce the immutable 1.1 lock for old receipts and presets.
 * @returns Verified manifests, applicable programs and the finite stock survey index. */
async function install(extensions: readonly FloorManifest[], historical: boolean) {
  if (extensions.length > 32) throw new RangeError("Floor installation pack budget exceeded");
  const [objects, ...extras] = await Promise.all([
    entry(historical ? interiorManifest : functionalInteriorManifest),
    ...extensions.map(entry),
  ]);
  const member = historical ? p.member : p.seating;
  const station = historical ? p.station : p.surface;
  const rules = floorRules(member);
  const goals = historical ? [] : floorGoals;
  const policyPin = await canonicalHash(
    historical
      ? [historicalPolicy, rules, roomScope, capacity]
      : [p, rules, goals, roomScope, capacity],
  );
  const layout = await entry({
    schemaVersion: 1,
    namespace: "layout",
    version: "1.0.0-" + policyPin,
    dependencies: [objects.pin],
    symbols: historical ? layoutSymbols : goalSymbols,
  });
  const manifests = freezeData([objects, layout, ...extras]);
  const metadata = await loadCatalog(
    manifests.map((m) => m.pin),
    {
      read: (pin) => {
        const source = manifests.find((m) => m.pin.digest === pin.digest);
        return Promise.resolve(source && new TextEncoder().encode(source.text));
      },
    },
  );
  const stock = floorStock(metadata, station, member);
  return Object.freeze({
    metadata,
    manifests,
    pin: objects.pin,
    rules,
    goals,
    station,
    member,
    stock,
  });
}

/** @param metadata - Independent catalog with validated output types.
 * @param station - Interface that owns outgoing uses. @param member - Interface using one station.
 * @returns Only concrete stock with one unambiguous membership direction. */
function floorStock(metadata: Catalog, station: string, member: string) {
  const types = new Set<string>();
  for (const parent of [station, member]) {
    for (const { type } of metadata.providerOutputsForType(parent, floorContext)) types.add(type);
  }
  if (types.size > 128) throw new RangeError("Floor survey type budget exceeded");
  const stock = [...types].sort().map((type) => {
    const outgoing = metadata.isSubtype(type, station);
    if (outgoing === metadata.isSubtype(type, member))
      throw new RangeError("Ambiguous floor assignment direction");
    return { type, outgoing };
  });
  return freezeData(stock);
}

export type FloorCatalog = Awaited<ReturnType<typeof install>>;
let installed: Promise<FloorCatalog> | undefined;
let retained: Promise<FloorCatalog> | undefined;

/** @param historical - Select exact legacy bytes for an already pinned edition.
 * @returns Shared installation with immutable manifest bytes. No writer or viewer is initialized. */
export const installedFurnishing = (historical = false) =>
  historical ? (retained ??= install([], true)) : (installed ??= install([], false));

/** @param extensions - Trusted manifest data, with executable code linked independently at the worker.
 * @returns A separate catalog lock. A director command cannot add providers to an existing World. */
export const extendFurnishing = (extensions: readonly FloorManifest[]) =>
  install(extensions, false);

/** @param lock - Exact World address. @param supplied - Optional trusted host installation.
 * @returns Only an independently reconstructed match. Never upgrade old World data on read. */
export async function forFloorLock(lock: string, supplied?: FloorCatalog) {
  const current = supplied ?? (await installedFurnishing());
  if (current.metadata.lock === lock) return current;
  if (!supplied) {
    const previous = await installedFurnishing(true);
    if (previous.metadata.lock === lock) return previous;
  }
  throw Error("Wrong installed floor catalog");
}

/** @param head - Independent root address. @returns Public command envelope for this installation. */
export function emptyFloorDraft(head: WorldGenesis): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    world: head.world,
    timeline: head.timeline,
    catalog: head.catalog,
    commandId: "layout:generate",
    seed: head.seed,
    context: floorContext,
    scope: { ...roomScope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [],
    constraints: [],
  };
}

/** Compile ordinary pack data against formal roles, never against a player's role names.
 * @param head - Host-selected World with the installed metadata. @param edition - Its checked rule bytes. @returns Trusted rule projection. */
export async function floorPrograms(head: WorldGenesis, edition: FloorCatalog) {
  const { metadata, rules, station } = edition;
  const auth = floorAuthority(head);
  const admitted = await new GenerationGateway(metadata, auth).admitDraft({
    ...emptyFloorDraft(head),
    entities: [{ id: "station", type: station, reuse: "new" }],
    rules,
  });
  if (admitted.kind !== "Admitted") throw Error("Missing floor rule IR");
  return {
    catalog: metadata.lock,
    complete: true,
    programRoles: admitted.ir.entities,
    programs: admitted.ir.rules.map((rule) => ({
      ...rule,
      id: rule.id.replace(/^local:/u, "layout:"),
    })),
    defaultAssumption: { rule: p.useRule, effect: "orientation" },
    relationTriggers: [{ rule: p.useRule, effect: parseLocalId("access", "") }],
  };
}
