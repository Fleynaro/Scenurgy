import { parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { Catalog, PackPin, SymbolDefinition } from "@scenurgy/contracts";
import type { RuleProjection, InspectedInstallation } from "@scenurgy/generation/planning";
import {
  inspectInstalledRules,
  mergeRuleGuides,
  referenceRuleCatalogs,
} from "../../composition/rule-catalog";
import { playerCapabilities } from "../capabilities/registry";
import { describeConstructive, describeRelations, indexSymbols } from "./rule-description";
import type {
  InspectorCatalog,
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

/** All diagnostics in one row come from one activation of a single catalog or export. */
interface SourceSet
  extends Pick<
    InspectedInstallation,
    "id" | "name" | "providerSource" | "implementations" | "projections"
  > {
  readonly scope: InspectorScope;
  readonly settings: readonly string[];
  readonly metadata?: Catalog;
  readonly definitions: readonly SymbolDefinition[];
  readonly usage?: Readonly<Record<string, string>>;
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

/** Project only scoped registrations. A third-party manifest with no linked readback
 * remains visible as a declaration, with its exact pin and no invented file path.
 * @param set - Discovered vocabulary and contributing packs for one setting.
 * @param retained - Original records from independently inspected earlier editions.
 * @returns Plain, detached records, never pack functions or live provider instances. */
function inspect(set: SourceSet, retained: readonly RetainedRuleEdition[] = []) {
  const guide = mergeRuleGuides(set.projections);
  const origins = new Map<string, { pack: string; source: string }>();
  for (const projection of set.projections) {
    for (const [id, source] of Object.entries(projection.sources)) {
      if (origins.has(id)) throw Error("Duplicate namespace provenance for " + id);
      origins.set(id, { pack: projection.pack, source });
    }
  }
  const symbols: InspectorSymbol[] = set.definitions.map((s) => {
    const ns = namespace(s.id);
    const pin = set.metadata?.packPin(ns);
    const origin = origins.get(ns);
    const linkedSource =
      s.kind === "provider" || s.kind === "design" ? set.providerSource : undefined;
    const description = guide[s.id]?.description ?? set.usage?.[s.id];
    const impl = set.implementations?.get(s.id);
    return {
      ...s,
      pack: origin?.pack ?? ns,
      source: guide[s.id]?.source ?? linkedSource ?? origin?.source ?? "Installed manifest",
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

  const constructive = set.projections.flatMap((p) => p.constructive ?? []);
  const relational = set.projections.flatMap((p) => p.relational ?? []);
  const constructs = new Map(constructive.map((rule) => [rule.id, rule]));
  const relations = new Map(relational.map((rule) => [rule.id, rule]));
  if (
    new Set([...constructs.keys(), ...relations.keys()]).size !==
    constructive.length + relational.length
  )
    throw Error("Duplicate rule readback for " + set.id);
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
      else if (relation)
        row = describeRelations(
          relation,
          index,
          origin,
          new Map(Object.entries(guide[s.id]?.owners ?? {})),
        );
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

      const metadata = guide[s.id];
      return {
        ...row,
        ...(metadata && { name: metadata.name, description: metadata.description }),
        retained: retained.filter(({ definition }) => definition.id === s.id),
      };
    });
  return { rules, symbols, installation };
}

type Snapshot = ReturnType<typeof inspect>;
/** Historical definitions are indexed by both recipient and lock. A similarly named
 * program in an unrelated installation cannot occupy an execution evidence row. */
const archived = new WeakMap<InspectorCatalog, Map<string, Map<string, Snapshot>>>();

/** @param sources - Active and supported historical readbacks. @returns One catalog,
 * leaving other editions discoverable without copying them into the active vocabulary. */
async function inspectCatalog(
  sources: InspectedInstallation & {
    readonly scope: InspectorScope;
    readonly usage?: SourceSet["usage"];
  },
) {
  const snapshot = async (
    metadata: Catalog,
    projections: readonly RuleProjection[],
    retained?: readonly RetainedRuleEdition[],
  ) =>
    inspect(
      {
        id: sources.id,
        name: sources.name,
        scope: sources.scope,
        settings: [sources.setting],
        definitions: await readSymbols(metadata, sources.setting),
        metadata,
        projections,
        ...(sources.usage && metadata.lock === sources.metadata.lock && { usage: sources.usage }),
        ...(sources.implementations && { implementations: sources.implementations }),
        ...(sources.providerSource && { providerSource: sources.providerSource }),
      },
      retained,
    );
  const snapshots = new Map<string, Snapshot>();
  const retained: RetainedRuleEdition[] = [];
  for (const { name, metadata, projections } of sources.historical) {
    if (metadata.lock === sources.metadata.lock || snapshots.has(metadata.lock)) continue;
    const edition = await snapshot(metadata, projections);
    snapshots.set(metadata.lock, edition);
    for (const { definition } of edition.rules)
      retained.push({ name, lock: metadata.lock, pins: edition.installation.pins, definition });
  }
  return { current: await snapshot(sources.metadata, sources.projections, retained), snapshots };
}

/** @returns Current, retained and reference installations plus their unbound exports.
 * The same trusted pack readbacks supply the Director's scoped rule descriptions. */
async function readInstalledCatalog() {
  const players = await Promise.all(
    playerCapabilities.map(async (capability) => {
      const { metadata, authority, usage } = await capability.admission(readContext);
      const { setting } = authority.context;
      const projections = await inspectInstalledRules(metadata, setting);
      const historical = await Promise.all(
        projections
          .flatMap((p) => p.retained ?? [])
          .map(async (edition) => ({
            ...edition,
            projections: await inspectInstalledRules(edition.metadata, setting),
          })),
      );
      return inspectCatalog({
        id: capability.id,
        name: capability.title,
        scope: "Player",
        metadata,
        setting,
        usage,
        projections,
        historical,
      });
    }),
  );
  const { catalogs, templates } = await referenceRuleCatalogs();
  const references = await Promise.all(
    catalogs.map((ref) => inspectCatalog({ ...ref, scope: "Reference" })),
  );
  const hosts = [...players, ...references];
  const all = [
    ...hosts.map((h) => h.current),
    ...templates.map((template) =>
      inspect({ ...template, scope: "Pack export", settings: [], projections: [template] }),
    ),
  ];
  if (new Set(all.map((s) => s.installation.id)).size !== all.length)
    throw Error("Ambiguous inspection installation");
  const result = {
    rules: all.flatMap((s) => s.rules),
    symbols: all.flatMap((s) => s.symbols),
    installations: all.map((s) => s.installation),
  };
  archived.set(result, new Map(hosts.map((h) => [h.current.installation.id, h.snapshots])));
  return result;
}

let catalog: Promise<InspectorCatalog> | undefined;
/** @returns A cached immutable inventory. Discovery failures can be retried from the modal. */
export function discoverCatalog(): Promise<InspectorCatalog> {
  return (catalog ??= readInstalledCatalog().catch((error: unknown) => {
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

/** @param catalog - Current build or a previously projected view.
 * @param installation - Recipient of the inspected command. @param lock - Exact run lock.
 * @returns Definitions from the matching edition with current-only registrations still
 * searchable. An unknown or unrelated lock never projects a different program. */
export function discoverEdition(
  catalog: InspectorCatalog,
  installation: string,
  lock: string,
): Promise<InspectorCatalog> {
  const current = originalCatalog.get(catalog) ?? catalog;
  const historical = archived.get(current)?.get(installation)?.get(lock);
  if (!historical) return Promise.resolve(current);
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
  return Promise.resolve(projected);
}
