import { parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import type { Catalog, LocalRule, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import type { ConstructiveRule } from "@scenurgy/solver";
import {
  accessPolicyIds,
  accessPrograms,
  buildingFrontageOperations,
  frontageDeclarations,
  frontagePolicyIds,
  frontagePrograms,
  siteRules,
  siteRuleGuide,
} from "@scenurgy/settlement-pack";
import { floorRuleGuide } from "@scenurgy/interior-pack";
import { floorContext, floorPrograms } from "@scenurgy/world-host/furnishing";
import type { FloorCatalog } from "@scenurgy/world-host/furnishing";
import { installedAccess, installedGoalAccess } from "../../composition/access-catalog";
import { playerCapabilities } from "../capabilities/registry";
import { playerGenesis } from "../capabilities/contract";
import { playerFloorEdition } from "../capabilities/floor-installation";
import { describeConstructive, describeRelations, indexSymbols } from "./rule-description";
import type {
  InspectorCatalog,
  InspectorDefinition,
  InspectorInstallation,
  InspectorRule,
  InspectorScope,
  InspectorSymbol,
  RetainedRuleEdition,
} from "./catalog-types";

export type * from "./catalog-types";
export { describeDirectorRule } from "./rule-description";

/** Metadata admission needs a well-formed host address. No journal, writer, renderer, or
 * worker is allocated, and these inspection-only identities never enter a real command. */
const readContext = {
  identity: {
    world: parseDurableId("inspector:metadata", ""),
    timeline: parseDurableId("inspector:catalog", ""),
  },
  seed: parseWorldSeed(0),
};

/** Repository declaration sites, including the distinction between a manifest namespace and
 * the actual pack that owns its semantics. Independently installed manifest pins stay exact. */
const source = (pack: string, path: string) => ({ pack, source: path });
const siteSource = source("Settlement", "asset-packs/settlement/site/policy.ts");
const floorSource = source("Interior", "asset-packs/interior/layout/policy.ts");
const interiorSource = source("Interior", "asset-packs/interior/index.ts");
const accessSource = source("Settlement", "asset-packs/settlement/semantics/access-policy.ts");
const accessLinks = source("Settlement", "apps/client/composition/access-catalog.ts");
const frontageSource = source(
  "Settlement",
  "asset-packs/settlement/semantics/building-frontage.ts",
);

interface HistoricalProgram {
  readonly name: string;
  readonly lock: string;
  readonly pins: readonly PackPin[];
  readonly programs: readonly InspectorDefinition[];
}
interface Programs {
  readonly guide?: Readonly<
    Record<string, { readonly name: string; readonly description: string }>
  >;
  readonly constructive?: readonly ConstructiveRule[];
  readonly relational?: readonly LocalRule[];
  readonly owners?: ReadonlyMap<string, string>;
  readonly retained?: readonly HistoricalProgram[];
}
interface SourceSet extends Programs {
  readonly id: string;
  readonly name: string;
  readonly scope: InspectorScope;
  readonly settings: readonly string[];
  readonly metadata?: Catalog;
  readonly definitions: readonly SymbolDefinition[];
  readonly usage?: Readonly<Record<string, string>>;
  readonly origin: (symbol: SymbolDefinition) => ReturnType<typeof source>;
  readonly implementations?: ReadonlyMap<
    string,
    { readonly capabilities: readonly string[]; readonly design: string; readonly version: string }
  >;
}

/** Follow every page of the scoped catalog. Both the continuation and every returned symbol
 * belong to this installation; identical symbol names in another setting confer no visibility. */
async function readSymbols(metadata: Catalog, setting: string) {
  const symbols: SymbolDefinition[] = [];
  let cursor: string | undefined;
  do {
    const page = await metadata.discover({ setting }, { limit: 100, ...(cursor && { cursor }) });
    symbols.push(...page.symbols);
    cursor = page.next;
  } while (cursor);
  return symbols;
}
function namespace(id: string) {
  return id.slice(0, id.indexOf(":"));
}

/** Exact pins come from the verified catalog, including cross-pack provider contributions. */
function visiblePins(symbols: readonly InspectorSymbol[]): readonly PackPin[] {
  const pins = new Map<string, PackPin>();
  for (const s of symbols) if (s.pin) pins.set(s.pin.namespace, s.pin);
  return [...pins.values()].sort((a, b) => a.namespace.localeCompare(b.namespace));
}
async function compiledFloor(edition: FloorCatalog) {
  const compiled = await floorPrograms(playerGenesis(readContext, edition.metadata.lock), edition);
  return {
    constructive: edition.goals,
    relational: compiled.programs,
    owners: new Map(compiled.programRoles.map((role) => [role.id, role.type])),
  };
}

/** A retained World can share a rule ID with current stock while its formal operand is Chair
 * instead of Seating. Preserve the exact old program and lock without duplicating catalog rows. */
async function floorPolicies(): Promise<Programs> {
  const [active, stock, historical] = await Promise.all([
    playerFloorEdition(),
    playerFloorEdition("stock"),
    playerFloorEdition(true),
  ]);
  const retained = await Promise.all(
    [
      { edition: stock, name: "Stock-only furniture layout" },
      { edition: historical, name: "Historical furniture layout" },
    ]
      .filter(({ edition }) => edition.metadata.lock !== active.metadata.lock)
      .map(async ({ edition, name }) => {
        const { constructive, relational } = await compiledFloor(edition);
        return {
          name,
          lock: edition.metadata.lock,
          pins: edition.manifests.map((m) => m.pin),
          programs: [...constructive, ...relational],
        };
      }),
  );
  return { ...(await compiledFloor(active)), retained, guide: floorRuleGuide };
}

/** A registration without a published source location still has its real namespace, digest
 * and discovered definition. Never guess a repository filename for third-party metadata. */
const manifestOrigin = (s: SymbolDefinition) => source(namespace(s.id), "Installed manifest");
const playerOrigins: Readonly<Record<string, SourceSet["origin"]>> = {
  site: () => siteSource,
  furnishing: (s) =>
    namespace(s.id) === "layout"
      ? floorSource
      : namespace(s.id) === "interior"
        ? interiorSource
        : manifestOrigin(s),
  terrain: () => source("Nature", "apps/client/terrain/generation/terrain-design.ts"),
  "terrain-portal": () => source("Nature", "apps/world-host/terrain-portals/catalog.ts"),
};
async function playerSources(): Promise<SourceSet[]> {
  const floor = await floorPolicies();
  const programs: Readonly<Record<string, Programs>> = {
    site: { constructive: siteRules, guide: siteRuleGuide() },
    furnishing: floor,
  };
  return Promise.all(
    playerCapabilities.map(async (capability) => {
      const { metadata, authority, usage } = await capability.admission(readContext);
      const { setting } = authority.context;
      return {
        id: capability.id,
        name: capability.title,
        scope: "Player",
        settings: [setting],
        metadata,
        definitions: await readSymbols(metadata, setting),
        ...programs[capability.id],
        ...(usage && { usage }),
        origin: playerOrigins[capability.id] ?? manifestOrigin,
      };
    }),
  );
}
async function accessPolicies(): Promise<SourceSet> {
  const [current, historical] = await Promise.all([installedGoalAccess(), installedAccess()]);
  // This is the formal owner bound for the pack artifact digest in baseManifest().
  const owner = parseLocalId("owner", "");
  const relational = accessPrograms(owner);
  const setting = accessPolicyIds.setting;
  const definitions = await readSymbols(current.metadata, setting);
  const historicalDefinitions = await readSymbols(historical.metadata, setting);
  const oldPins = new Map<string, PackPin>();
  for (const symbol of historicalDefinitions) {
    const pin = historical.metadata.packPin(namespace(symbol.id));
    if (pin) oldPins.set(pin.namespace, pin);
  }
  return {
    id: "access",
    name: "Physical access",
    scope: "Reference",
    settings: [setting],
    metadata: current.metadata,
    definitions,
    constructive: current.goals,
    relational,
    owners: new Map([[owner, accessPolicyIds.area]]),
    retained: [
      {
        name: "Historical access installation",
        lock: historical.catalog,
        pins: [...oldPins.values()],
        programs: relational,
      },
    ],
    origin: (symbol) => (["design", "provider"].includes(symbol.kind) ? accessLinks : accessSource),
    implementations: new Map(current.providers.map((provider) => [provider.id, provider])),
  };
}

/** The frontage pack exports a policy template. Its host supplies the setting and the two
 * formal role names, hence it cannot acquire a player catalog lock through this browser. */
function frontagePolicies(): SourceSet {
  const parcel = parseLocalId("parcel", ""),
    building = parseLocalId("building", "");
  const externalTypes = frontageDeclarations.requiredTypes.map((id) => ({
    id,
    kind: "type" as const,
    label: id.slice(id.indexOf(":") + 1).replace(/([a-z])([A-Z])/gu, "$1 $2"),
  }));
  return {
    id: "frontage",
    name: "Building frontage",
    scope: "Pack export",
    settings: [],
    definitions: [
      ...externalTypes,
      ...frontageDeclarations.vocabulary,
      ...buildingFrontageOperations,
      ...frontageDeclarations.rules.map((s) => ({ ...s, kind: "rule" as const })),
    ],
    usage: Object.fromEntries(
      externalTypes.map((s) => [
        s.id,
        "The frontage policy requires the host to supply this type when installing the export.",
      ]),
    ),
    relational: frontagePrograms({ parcel, building }),
    owners: new Map([
      [parcel, frontagePolicyIds.parcel],
      [building, frontagePolicyIds.building],
    ]),
    origin: () => frontageSource,
  };
}

/** Project all registered symbols, including a discoverable rule whose third-party body the
 * host has not exposed. Such metadata cannot be presented as an executable or a fired rule. */
function inspect(set: SourceSet) {
  const symbols: InspectorSymbol[] = set.definitions.map((s) => {
    const pin = set.metadata?.packPin(namespace(s.id));
    const description = set.usage?.[s.id];
    const impl = set.implementations?.get(s.id);
    return {
      ...s,
      ...set.origin(s),
      installation: set.id,
      ...(pin && { pin }),
      ...(description && { description }),
      ...(impl && {
        capabilities: impl.capabilities,
        implementationVersion: impl.version,
        implementationDesign: impl.design,
      }),
    };
  });
  const installation: InspectorInstallation = {
    id: set.id,
    name: set.name,
    scope: set.scope,
    ...(set.metadata && { lock: set.metadata.lock }),
    pins: visiblePins(symbols),
    settings: set.settings,
  };
  const index = indexSymbols(symbols);
  const constructs = new Map(set.constructive?.map((rule) => [rule.id, rule]));
  const relations = new Map(set.relational?.map((rule) => [rule.id, rule]));
  for (const id of [...constructs.keys(), ...relations.keys()]) {
    if (index.byId.get(id)?.kind !== "rule")
      throw Error("Program has no visible registration: " + id);
  }
  const rules: InspectorRule[] = symbols
    .filter((s) => s.kind === "rule")
    .map((s) => {
      const origin = {
        installation: set.id,
        scope: set.scope,
        source: s.source,
        pack: s.pack,
        ...(s.pin && { pin: s.pin }),
      };
      const construct = constructs.get(s.id),
        relation = relations.get(s.id);
      let row: InspectorRule;
      if (construct) row = describeConstructive(construct, index, origin);
      else if (relation) row = describeRelations(relation, index, origin, set.owners ?? new Map());
      else
        row = {
          ...origin,
          id: s.id,
          name: s.label,
          description:
            "The manifest declares these effects. The host has not exposed the executable body for inspection.",
          kind: "Registration",
          entities: [],
          compatibleTypes: [],
          operations: [],
          providers: [],
          triggers: [],
          outputs: [],
          effects: s.effects ?? [],
          definition: s,
          retained: [],
        };
      const retained: RetainedRuleEdition[] = [];
      for (const edition of set.retained ?? []) {
        const definition = edition.programs.find((p) => p.id === s.id);
        if (definition)
          retained.push({ name: edition.name, lock: edition.lock, pins: edition.pins, definition });
      }
      return { ...row, ...set.guide?.[s.id], retained };
    });
  return { rules, symbols, installation };
}

let catalog: Promise<InspectorCatalog> | undefined;
/** @returns All current player installs, shipped access rules and unbound frontage exports.
 * Only immutable installation data is cached. Local command rules and World evidence are scoped
 * by their callers and cannot leak into the next inspection. A failed load is retryable. */
export function discoverCatalog(): Promise<InspectorCatalog> {
  return (catalog ??= Promise.all([playerSources(), accessPolicies()])
    .then(([players, access]) => {
      const sets = [...players, access, frontagePolicies()].map(inspect);
      return {
        rules: sets.flatMap((s) => s.rules),
        symbols: sets.flatMap((s) => s.symbols),
        installations: sets.map((s) => s.installation),
      };
    })
    .catch((error: unknown) => {
      catalog = undefined;
      throw error;
    }));
}

/** Overlay only the requested installation, leaving unrelated definitions and current-only
 * symbols searchable. A removed historical symbol is also inspectable if its old lock supplied it. */
function overlay<T extends { readonly id: string; readonly installation: string }>(
  current: readonly T[],
  installation: string,
  edition: readonly T[],
): T[] {
  const pending = new Map(edition.map((row) => [row.id, row]));
  const result = current.map((row) => {
    if (row.installation !== installation) return row;
    const replacement = pending.get(row.id);
    pending.delete(row.id);
    return replacement ?? row;
  });
  return [...result, ...pending.values()];
}
const originalCatalog = new WeakMap<InspectorCatalog, InspectorCatalog>();
const historicalFloors = new WeakMap<FloorCatalog, Promise<ReturnType<typeof inspect>>>();

/** @param catalog - Catalog already discovered for this build or a previously projected view.
 * @param installation - Capability that owns the inspected command. @param lock - Exact run lock.
 * @returns Historical floor metadata/IR for its matched rules, with current-only registrations
 * still available for browsing. An unknown or unrelated lock never projects a different edition. */
export async function discoverEdition(
  catalog: InspectorCatalog,
  installation: string,
  lock: string,
): Promise<InspectorCatalog> {
  const current = originalCatalog.get(catalog) ?? catalog;
  const host = current.installations.find((i) => i.id === installation);
  if (installation !== "furnishing" || !host || host.lock === lock) return current;
  const retained = await Promise.all([playerFloorEdition(true), playerFloorEdition("stock")]);
  const edition = retained.find((floor) => floor.metadata.lock === lock);
  if (!edition) return current;
  let snapshot = historicalFloors.get(edition);
  if (!snapshot) {
    const { setting } = floorContext;
    snapshot = Promise.all([readSymbols(edition.metadata, setting), compiledFloor(edition)])
      .then(([definitions, programs]) =>
        inspect({
          ...host,
          ...programs,
          settings: [setting],
          metadata: edition.metadata,
          definitions,
          origin: playerOrigins.furnishing ?? manifestOrigin,
        }),
      )
      .catch((error: unknown) => {
        historicalFloors.delete(edition);
        throw error;
      });
    historicalFloors.set(edition, snapshot);
  }
  const historical = await snapshot;
  const currentRules = new Map(
    current.rules.filter((r) => r.installation === installation).map((r) => [r.id, r]),
  );
  const rules = historical.rules.map((r) => ({
    ...r,
    editionLock: lock,
    retained: currentRules.get(r.id)?.retained ?? [],
  }));
  const symbols = historical.symbols.map((s) => ({ ...s, editionLock: lock }));
  const projected = {
    ...current,
    rules: overlay(current.rules, installation, rules),
    symbols: overlay(current.symbols, installation, symbols),
  };
  originalCatalog.set(projected, current);
  return projected;
}
