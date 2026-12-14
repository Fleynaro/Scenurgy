import { staticFloorSupportQuery } from "@scenurgy/asset-sdk";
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
  joineryStockParameters,
  layoutSymbols,
} from "@scenurgy/interior-pack";
import type { LinkedSemantics, RuleInspection } from "@scenurgy/generation/planning";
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
 * @param semantics - Optional independent policies admitted by this host.
 * @returns Verified manifests, applicable programs and the finite stock survey index. */
async function install(
  extensions: readonly FloorManifest[],
  historical: boolean,
  semantics: readonly LinkedSemantics[] = [],
) {
  if (extensions.length + semantics.length > 32)
    throw new RangeError("Floor installation pack budget exceeded");
  const [objects, ...extras] = await Promise.all([
    entry(historical ? interiorManifest : functionalInteriorManifest),
    ...extensions.map(entry),
    ...semantics.map((link) => entry(link.manifest)),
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
  // Keep the stock policy pin byte-identical. Each independent program has its
  // own manifest and exact dependencies in the combined catalog lock.
  const contributions = semantics.map((link) => {
    if (link.setting !== floorContext.setting) throw RangeError("Wrong semantic setting");
    const projection = link.project(metadata);
    if (!projection) throw RangeError("Missing semantic implementation");
    return projection;
  });
  const predicates = Object.freeze(semantics.flatMap((link) => link.predicates));
  // Use only linked declarations, never the type a consumer happens to request.
  // Multiple measured uses can require one interface; no use can change its meaning.
  const interfaces = new Map<string, string>([[p.seatedUse, station]]);
  for (const { symbol, requiresType } of predicates) {
    if (requiresType === undefined) continue;
    if (interfaces.has(symbol.id)) throw RangeError("Duplicate floor use " + symbol.id);
    interfaces.set(symbol.id, requiresType);
  }
  const activeGoals = freezeData([...goals, ...contributions.flatMap((p) => p.constructive ?? [])]);
  for (const { match } of activeGoals)
    if (
      match.kind === "role" &&
      match.requestedBy !== undefined &&
      interfaces.get(match.requestedBy) !== match.type
    )
      throw RangeError("Missing or conflicting floor use " + match.requestedBy);
  const stock = floorStock(metadata, objects.pin, station, member);
  return Object.freeze({
    metadata,
    manifests,
    pin: objects.pin,
    rules,
    goals: activeGoals,
    requiredInterfaces: freezeData([...interfaces]),
    contributions: Object.freeze(contributions),
    predicates,
    station,
    member,
    ...stock,
  });
}

/** @param metadata - Exact catalog with validated output types and finite choices.
 * @param stockPin - Unmodified historical stock manifest for this installed edition.
 * @param station - Interface that owns outgoing uses. @param member - Interface using one station.
 * @returns One immutable survey index and exact output parameter capabilities, derived once at installation. */
function floorStock(metadata: Catalog, stockPin: PackPin, station: string, member: string) {
  const types = new Set<string>();
  const domains = new Map<string, Readonly<Record<string, readonly string[]>>>();
  const supportReaders = new Set<string>();
  const byValue = new Map<string, Set<string>>();
  // Keys are unambiguous: symbol and parameter names cannot contain these separators.
  const offer = (provider: string, type: string) => provider + "/" + type;
  const choice = (field: string, value: string) => field + "\0" + value;
  for (const parent of [station, member]) {
    for (const { type, provider } of metadata.providerOutputsForType(parent, floorContext)) {
      types.add(type);
      const key = offer(provider.id, type);
      if (provider.planReads?.includes(staticFloorSupportQuery.contract)) supportReaders.add(key);
      if (domains.has(key)) continue;
      // The exact unchanged stock editions predate the optional manifest field.
      // An independent implementation or changed edition cannot inherit this decoder contract.
      const legacy =
        metadata.packPin(provider.id.split(":")[0] ?? "")?.digest === stockPin.digest
          ? joineryStockParameters.find((row) => row.provider === provider.id && row.type === type)
          : undefined;
      const declaration = provider.parameterChoices?.filter((row) => row.outputType === type);
      const exposed = declaration
        ? declaration.map(({ parameter, values }) => [parameter, values] as const)
        : Object.entries(legacy?.fields ?? {});
      // The current floor only knows these two projections. Other advertised inputs
      // remain available to a host that actually understands their semantic binding.
      const applicable = exposed.filter(([field]) => field === "wood" || field === "style");
      if (!applicable.length) continue;
      domains.set(key, Object.freeze(Object.fromEntries(applicable)));
      for (const [field, values] of applicable) {
        for (const value of values) {
          const key = choice(field, value);
          const candidates = byValue.get(key);
          if (candidates) candidates.add(type);
          else byValue.set(key, new Set([type]));
        }
      }
    }
  }
  if (types.size > 128) throw new RangeError("Floor survey type budget exceeded");
  const stock = [...types].sort().map((type) => {
    const outgoing = metadata.isSubtype(type, station);
    if (outgoing === metadata.isSubtype(type, member))
      throw new RangeError("Ambiguous floor assignment direction");
    return { type, outgoing };
  });
  return {
    stock: freezeData(stock),
    /** @param provider - Admitted exact operation. @param type - Its selected output.
     * @returns The finite input domain or no supported construction projection. */
    parameterDomain: (provider: string, type: string) => domains.get(offer(provider, type)),
    /** @param provider - Selected pinned operation. @param type - Exact output.
     * @returns Whether this room host and manifest agree on the floor planning read contract. */
    canReadFloor: (provider: string, type: string) => supportReaders.has(offer(provider, type)),
    /** @param type - Scope member requirement. @param field - Known projection key.
     * @param value - Requested literal. @returns Whether any compatible installed output advertises it.
     * This checks the vocabulary of a vacuous rule without asserting any member exists. */
    supportsParameter(type: string, field: string, value: string): boolean {
      const candidates = byValue.get(choice(field, value));
      if (candidates)
        for (const output of candidates) if (metadata.isSubtype(output, type)) return true;
      return false;
    },
  };
}

export type FloorCatalog = Awaited<ReturnType<typeof install>>;
let installed: Promise<FloorCatalog> | undefined;
let retained: Promise<FloorCatalog> | undefined;

/** @param historical - Select exact legacy bytes for an already pinned edition.
 * @returns Shared installation with immutable manifest bytes. No writer or viewer is initialized. */
export const installedFurnishing = (historical = false) =>
  historical ? (retained ??= install([], true)) : (installed ??= install([], false));

/** @param extensions - Trusted manifest data, with executable code linked independently at the worker.
 * @param semantics - Checked independent SDK programs and versioned operation identity.
 * @returns A separate catalog lock. A director command cannot add providers to an existing World. */
export const extendFurnishing = (
  extensions: readonly FloorManifest[],
  semantics: readonly LinkedSemantics[] = [],
) => install(extensions, false, semantics);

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
export async function floorPrograms(
  head: WorldGenesis,
  edition: Pick<FloorCatalog, "metadata" | "station" | "rules"> & {
    readonly contributions?: readonly RuleInspection[];
  },
) {
  const { metadata, rules, station } = edition;
  const auth = floorAuthority(head);
  const admitted = await new GenerationGateway(metadata, auth).admitDraft({
    ...emptyFloorDraft(head),
    entities: [{ id: "station", type: station, reuse: "new" }],
    rules,
  });
  if (admitted.kind !== "Admitted") throw Error("Missing floor rule IR");
  const roles = new Map(admitted.ir.entities.map((r) => [r.id, r.type]));
  const programs = admitted.ir.rules.map((rule) => ({
    ...rule,
    id: rule.id.replace(/^local:/u, "layout:"),
  }));
  for (const link of edition.contributions ?? [])
    for (const rule of link.relational ?? []) {
      for (const [name, type] of Object.entries(link.guide?.[rule.id]?.owners ?? {})) {
        const id = parseLocalId(name, "/owners");
        const prior = roles.get(id);
        if (prior && prior !== type) throw RangeError("Incompatible formal type " + name);
        roles.set(id, type);
      }
      programs.push(rule);
    }
  return {
    catalog: metadata.lock,
    complete: true,
    programRoles: [...roles].map(([id, type]) => ({ id, type })),
    programs,
    defaultAssumption: { rule: p.useRule, effect: "orientation" },
    relationTriggers: [{ rule: p.useRule, effect: parseLocalId("access", "") }],
  };
}
