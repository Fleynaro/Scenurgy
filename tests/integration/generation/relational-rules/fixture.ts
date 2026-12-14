import {
  author,
  Catalog,
  GenerationGateway,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type {
  GenerationDraft,
  LocalRuleDraft,
  RuleOverrideDraft,
  SymbolDefinition,
} from "@scenurgy/contracts";
import { equality, known, LogicalSession, unknown } from "@scenurgy/solver";
import type {
  CatalogRelationTrigger,
  EvidenceValue,
  LogicalReadPort,
  LogicalSessionOptions,
  OperationEvaluator,
  RoleScope,
} from "@scenurgy/solver";
import { WorldJournal } from "@scenurgy/world";

/** The same pack roles span a hospitality venue and a public reading room. */
export const scene = {
  tavern: "place:tavern",
  library: "place:library",
  unsafe: "table:a",
  safe: "table:b",
  desk: "desk:c",
  shared: "station:shared",
  farAtShared: "seat:shared-a",
  nearAtShared: "seat:shared-b",
  chairA: "seat:a",
  chairB: "seat:b",
  bench: "bench:c",
  spare: "seat:spare",
} as const;

const id = (name: string) => parseDurableId(name, "");
const entity = { kind: "entity" } as const;
const bool = { kind: "boolean" } as const;
const pair = { args: [entity, entity], result: bool } as const;
const direct = { ...pair, relation: { traversal: "direct" } } as const;
const hard = (effect: string) => ({
  id: effect,
  strength: "invariant" as const,
  replaceable: false,
});
const symbols: readonly SymbolDefinition[] = [
  { id: "kit:setting", kind: "setting", label: "Fixture setting" },
  ...["Place", "Surface", "Seat"].map((type) => ({
    id: "kit:" + type,
    kind: "type" as const,
    label: type,
  })),
  ...[
    ["Tavern", "Place"],
    ["Library", "Place"],
    ["Table", "Surface"],
    ["Desk", "Surface"],
    ["Bench", "Seat"],
  ].map(([type, parent]) => ({
    id: "kit:" + String(type),
    kind: "type" as const,
    label: String(type),
    parents: ["kit:" + String(parent)],
  })),
  {
    id: "kit:station",
    kind: "property",
    label: "Exact use assignment",
    property: {
      appliesTo: ["kit:Seat"],
      owner: "generation",
      domain: entity,
      targetType: "kit:Surface",
    },
  },
  ...["inventory", "serves", "needsAccess"].map((name) => ({
    id: "kit:" + name,
    label: name,
    kind: "operation" as const,
    signature: direct,
  })),
  ...["same", "hosts", "inReach"].map((name) => ({
    id: "kit:" + name,
    label: name,
    kind: "operation" as const,
    signature: pair,
  })),
  {
    id: "kit:exists",
    label: "Exists",
    kind: "operation",
    signature: {
      args: [{ kind: "collection" }, bool],
      result: bool,
      binder: "exists",
    },
  },
  { id: "kit:assign", kind: "rule", label: "Functional association", effects: [hard("pair")] },
  {
    id: "kit:interface",
    kind: "rule",
    label: "Common use interface",
    effects: [hard("obligation")],
  },
  {
    id: "kit:access",
    kind: "rule",
    label: "Measured reach constraint",
    effects: [{ id: "reach", strength: "hard", replaceable: true }],
  },
];

/** These are normal authoring ASTs, not callbacks evaluated by a tavern-specific solver. */
const surface = author.ref("surface"),
  member = author.variable("item");
const rules: readonly LocalRuleDraft[] = [
  {
    id: "local:assign",
    match: { type: "kit:Seat", as: "item", within: { ref: "venue" }, via: "kit:inventory" },
    // Being in the venue is not enough. A spare or another table's seat does not qualify.
    guard: author.call("kit:same", author.variable("item", ["kit:station"]), surface),
    derive: [author.require("pair", "kit:serves", surface, member)],
  },
  {
    id: "local:interface",
    match: { type: "kit:Seat", as: "item", within: { ref: "surface" }, via: "kit:serves" },
    derive: [author.require("obligation", "kit:needsAccess", surface, member)],
  },
  {
    id: "local:access",
    match: { type: "kit:Seat", as: "item", within: { ref: "surface" }, via: "kit:needsAccess" },
    // Importantly, "in reach" is a physical predicate, not a published relation.
    derive: [author.require("reach", "kit:inReach", surface, member)],
  },
];
const triggers: readonly CatalogRelationTrigger[] = [
  { rule: "kit:assign", effect: "pair" },
  { rule: "kit:interface", effect: "obligation" },
];

/** Independently supplied venue inventory and function assignment; storage does not imply use. */
const inventory: ReadonlyMap<string, readonly string[]> = new Map([
  [scene.tavern, [scene.chairA, scene.chairB, scene.spare, scene.nearAtShared]],
  [scene.library, [scene.bench, scene.farAtShared]],
]);
const assigned: ReadonlyMap<string, string> = new Map([
  [scene.chairA, scene.unsafe],
  [scene.chairB, scene.safe],
  [scene.bench, scene.desk],
  [scene.nearAtShared, scene.shared],
  [scene.farAtShared, scene.shared],
]);
const venues: ReadonlyMap<string, string> = new Map([
  [scene.unsafe, scene.tavern],
  [scene.safe, scene.tavern],
  [scene.desk, scene.library],
]);
// Metres in one fixture frame. This independent predicate will disagree with one
// legitimate functional assignment. It deliberately does not look up "serves".
const positions: ReadonlyMap<string, number> = new Map([
  [scene.unsafe, 0],
  [scene.chairA, 3],
  [scene.safe, 10],
  [scene.chairB, 10.4],
  [scene.desk, -5],
  [scene.bench, -4.5],
  [scene.spare, 50],
  [scene.shared, 0],
  [scene.nearAtShared, 0.5],
  [scene.farAtShared, 9],
]);

/** Test controls exercise evidence gaps, unsupported paths and actual backtracking. */
interface Options {
  /** Request role spellings; the catalog is always admitted with its original formal names. */
  readonly names?: { readonly venue: string; readonly surface: string };
  /** Extra declared identities permit sibling and alias cases without recompiling the rules. */
  readonly additional?: readonly {
    readonly role: string;
    readonly type: string;
    readonly id: string;
  }[];
  /** Install a typed formal schema, including structural negative controls. */
  readonly formals?: "abstract" | "missing" | "duplicate";
  /** Pack's declared type for its formal surface. Request may declare a broader type. */
  readonly formalSurfaceType?: string;
  /** Admitted director replacements use request-local names. */
  readonly overrides?: readonly RuleOverrideDraft[];
  /** Configure the catalog fixture's independently measured position as either mandatory or customary. */
  readonly customary?: boolean;
  /** Host opts this pinned effect into a finite assumption trial. */
  readonly tryDefault?: boolean;
  /** May be false when the host has only sampled the domain. */
  readonly allStationsKnown?: boolean;
  /** One offered branch lacks geometry while its siblings can still be fully measured. */
  readonly unmeasuredStation?: string;
  /** Independent admitted constraints can conflict with either the default or an actual invariant. */
  readonly constraints?: GenerationDraft["constraints"];
  readonly venue?: string;
  readonly venues?: readonly string[];
  readonly baseAssociation?: boolean;
  readonly rejectedRelation?: boolean;
  readonly surfaces?: readonly string[];
  readonly scopeOpen?: boolean;
  readonly unknownGuard?: boolean;
  readonly unknownGeometry?: boolean;
  readonly unknownRelation?: boolean;
  readonly lowerType?: string;
  readonly local?: readonly LocalRuleDraft[];
  readonly program?: readonly LocalRuleDraft[];
  readonly triggers?: readonly CatalogRelationTrigger[];
  readonly options?: LogicalSessionOptions;
}

/** @param raw - Evaluator arguments. @param read - Independent exact-identity fixture adapter. @returns Typed predicate evidence. */
function identities(
  raw: readonly EvidenceValue[],
  read: (a: string, b: string) => EvidenceValue,
): EvidenceValue {
  const [a, b] = raw;
  return a?.kind === "known" &&
    typeof a.value === "string" &&
    b?.kind === "known" &&
    typeof b.value === "string"
    ? read(a.value, b.value)
    : unknown("UnboundIdentity");
}

/**
 * @param options - Independent input and evidence variations of the same code path.
 * @returns A real admitted logical session; `measured` logs only independently evaluated physical pairs.
 */
export async function fixture(options: Options = {}) {
  const pin = { namespace: "kit", version: "1.0.0", digest: "e".repeat(64) };
  const descriptors =
    options.customary !== true
      ? symbols
      : symbols.map((symbol) =>
          symbol.id === "kit:access"
            ? {
                ...symbol,
                effects: [{ id: "reach", strength: "default" as const, replaceable: true }],
              }
            : symbol,
        );
  const catalog = await Catalog.open([pin], [{ ...pin, symbols: descriptors }]);
  const world = id("world:one"),
    timeline = id("timeline:one"),
    seed = parseWorldSeed(33);
  const journal = new WorldJournal({
    world,
    timeline,
    seed,
    catalog: catalog.lock,
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
  });
  const { head, view } = journal.snapshot();
  const authority = {
    world,
    timeline,
    seed,
    catalogId: catalog.lock,
    allowLocalRules: true,
    replaceableEffects: [{ rule: "kit:access", effect: "reach" }],
    allowPartial: false,
    scope: { frame: id("frame:one"), min: [0, 0, 0], max: [4, 4, 4] } as const,
    context: { setting: "kit:setting", continuity: id("story:one") },
  };
  const gateway = new GenerationGateway(catalog, authority);
  const draft: GenerationDraft = {
    schemaVersion: 1,
    op: "World.Generate",
    commandId: "cmd:layout",
    world,
    timeline,
    catalog: catalog.lock,
    context: authority.context,
    scope: { ...authority.scope, unit: "m" },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [
      { id: "venue", type: "kit:Place", reuse: "new" },
      { id: "surface", type: "kit:Surface", reuse: "new" },
    ],
    constraints: [author.require("venueHostsSurface", "kit:hosts", author.ref("venue"), surface)],
  };
  const compile = async (input: GenerationDraft) => {
    const result = await gateway.admitDraft(input);
    if (result.kind !== "Admitted") throw new Error("Fixture was not admitted");
    return result.ir;
  };
  const names = options.names ?? { venue: "venue", surface: "surface" };
  const ir = await compile({
    ...draft,
    entities: [
      { id: names.surface, type: "kit:Surface", reuse: "new" },
      ...(options.additional ?? []).map((x) => ({
        id: x.role,
        type: x.type,
        reuse: "new" as const,
      })),
      { id: names.venue, type: "kit:Place", reuse: "new" },
    ],
    constraints: [
      ...(options.constraints ?? []),
      author.require(
        "venueHostsSurface",
        "kit:hosts",
        author.ref(names.venue),
        author.ref(names.surface),
      ),
    ],
    rules: options.local ?? [],
    overrides: options.overrides ?? [],
  });
  const pack = await compile({
    ...draft,
    entities: draft.entities.map((role) =>
      role.id === "surface" ? { ...role, type: options.formalSurfaceType ?? role.type } : role,
    ),
    rules: (options.program ?? rules).map((rule) =>
      options.customary === true && rule.id === "local:access"
        ? {
            ...rule,
            derive: rule.derive.map((effect) => ({ ...effect, strength: "default" as const })),
          }
        : rule,
    ),
  });
  // Reverse program and trigger order to prove that the calibrated schedule, not
  // authoring order, makes the semantic chain work.
  const programs = [...pack.rules].reverse().map((rule) => ({
    ...rule,
    id: rule.id.replace("local:", "kit:"),
    ...(rule.id === "local:access" && options.lowerType !== undefined
      ? {
          collection: { ...rule.collection, type: options.lowerType },
        }
      : {}),
  }));
  const measured: [string, string][] = [];
  const operations = new Map<string, OperationEvaluator>([
    ["kit:same", equality],
    [
      "kit:hosts",
      (raw) =>
        identities(raw, (venue, station) =>
          known(station === scene.shared || venues.get(station) === venue),
        ),
    ],
    [
      "kit:serves",
      (raw) =>
        identities(raw, (station, seat) =>
          options.unknownRelation === true
            ? unknown("UseAssignmentUnverified")
            : known(options.rejectedRelation !== true && assigned.get(seat) === station),
        ),
    ],
    [
      "kit:needsAccess",
      (raw) => identities(raw, (station, seat) => known(assigned.get(seat) === station)),
    ],
    [
      "kit:inReach",
      (raw) =>
        identities(raw, (station, seat) => {
          measured.push([station, seat]);
          const x = positions.get(station),
            y = positions.get(seat);
          return x === undefined ||
            y === undefined ||
            options.unknownGeometry === true ||
            station === options.unmeasuredStation
            ? unknown("NoGeometry")
            : known(Math.abs(x - y) <= 0.75);
        }),
    ],
  ]);
  const port: LogicalReadPort = {
    catalogRules: {
      catalog: catalog.lock,
      complete: true,
      programs,
      ...(options.tryDefault === true
        ? { defaultAssumption: { rule: "kit:access", effect: "reach" } }
        : {}),
      ...(options.formals === undefined
        ? {}
        : {
            programRoles:
              options.formals === "missing"
                ? []
                : options.formals === "duplicate"
                  ? [...pack.entities, ...pack.entities]
                  : pack.entities,
          }),
      relationTriggers: [...(options.triggers ?? triggers)].reverse(),
    },
    operations,
    environment: (roles) => ({
      roles,
      shapes: {},
      members: (owner, via, type) => {
        if (via === "kit:inventory" && type === "kit:Seat")
          return { members: inventory.get(owner) ?? [], complete: options.scopeOpen !== true };
        if (options.baseAssociation === true && via === "kit:serves" && owner === scene.safe)
          return { members: [scene.chairB, scene.chairB], complete: true };
        // No relation rows have been published for these new role reservations.
        // The producer independently has to establish compatibility for the proposed pair.
        return { members: [], complete: true };
      },
      read: (seat, path) => {
        if (path[0] !== "kit:station" || (options.unknownGuard === true && seat === scene.spare))
          return unknown("NoFunctionEvidence");
        const station = assigned.get(seat);
        return station === undefined ? { kind: "absent" } : known(station);
      },
    }),
  };
  const contexts = options.venues ?? [options.venue ?? scene.tavern];
  const fresh = (role: string, records: readonly { id: string; type: string }[]): RoleScope => ({
    role,
    existing: [],
    existingComplete: true,
    freshComplete: role !== names.surface || options.allStationsKnown !== false,
    fresh: records.map((record) => ({ id: id(record.id), types: [record.type] })),
  });
  const scopes = [
    fresh(
      names.venue,
      contexts.map((venue) => ({
        id: venue,
        type: venue === scene.library ? "kit:Library" : "kit:Tavern",
      })),
    ),
    fresh(
      names.surface,
      (options.surfaces ?? [scene.safe]).map((station) => ({
        id: station,
        type: station === scene.desk ? "kit:Desk" : "kit:Table",
      })),
    ),
    ...(options.additional ?? []).map((extra) => fresh(extra.role, [extra])),
  ];
  const session = new LogicalSession(
    ir,
    head,
    view,
    catalog,
    scopes,
    port,
    undefined,
    undefined,
    options.options,
  );
  return { session, measured, journal, head };
}

/** @returns Original registered ASTs for structural negative controls, without mutating the fixture. */
export function packRules(): readonly LocalRuleDraft[] {
  return rules;
}
