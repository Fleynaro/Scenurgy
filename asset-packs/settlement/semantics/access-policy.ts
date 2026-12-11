import { freezeData, parseLocalId } from "@scenurgy/contracts";
import type {
  CollectionTerm,
  LocalId,
  LocalRule,
  SymbolDefinition,
  Term,
} from "@scenurgy/contracts";

/** Public vocabulary: these are catalog IDs, never entity identities, geometry or builder names. */
export const accessPolicyIds = Object.freeze({
  setting: "access:setting",
  area: "access:Area",
  passage: "access:Passage",
  member: "access:member",
  overWater: "access:overWater",
  support: "access:supported",
  crossing: "access:canCrossWater",
  within: "access:within",
} as const);

const ids = accessPolicyIds;
const entity = { kind: "entity" } as const;
const boolean = { kind: "boolean" } as const;
/** Functional roots of the separately installed access-goal vocabulary. */
export const accessGoalIds = Object.freeze({
  connect: "ingress:connect",
  serve: "ingress:serve",
  provideArea: "ingress:provideArea",
  providePassage: "ingress:providePassage",
} as const);

/** A connection requires a served area in this request scope. Serving a particular area
 * requires a passage belonging to that area. An authored qualifying goal or directed edge
 * can cover the same slot; the ordinary physical policy still checks every selected passage. */
export const accessGoals = freezeData([
  {
    id: accessGoalIds.provideArea,
    match: { kind: "scope", operation: accessGoalIds.connect },
    slot: {
      key: "ingress:servedArea",
      owner: "scope",
      type: ids.area,
      reuse: "new",
      satisfiedBy: { operation: accessGoalIds.serve },
    },
    require: [{ operation: accessGoalIds.serve, args: ["slot"] }],
  },
  {
    id: accessGoalIds.providePassage,
    match: { kind: "role", type: ids.area, operation: accessGoalIds.serve },
    slot: {
      key: "ingress:passage",
      owner: "owner",
      type: ids.passage,
      reuse: "new",
      satisfiedBy: { operation: ids.member, ownerArgument: 0 },
    },
    require: [{ operation: ids.member, args: ["owner", "slot"] }],
  },
] as const);

const goalLabels = {
  [accessGoalIds.provideArea]: "A connection requires a served area",
  [accessGoalIds.providePassage]: "A served area requires a passage",
};

/** Discoverable signatures and effect protections for the optional ingress manifest.
 * The historical access symbols and their independent support/water rules retain their own pin. */
export const accessGoalSymbols: readonly SymbolDefinition[] = freezeData([
  {
    id: accessGoalIds.connect,
    kind: "operation",
    label: "Connect the surveyed scope",
    settings: [ids.setting],
    signature: { args: [], result: boolean },
  },
  {
    id: accessGoalIds.serve,
    kind: "operation",
    label: "Provide passage for this area",
    settings: [ids.setting],
    signature: { args: [entity], result: boolean },
  },
  ...accessGoals.map(
    (rule): SymbolDefinition => ({
      id: rule.id,
      kind: "rule",
      label: goalLabels[rule.id],
      settings: [ids.setting],
      effects: [{ id: "construct", strength: "invariant", replaceable: false }],
    }),
  ),
]);

type Observation = typeof ids.overWater;
type Requirement = typeof ids.support | typeof ids.crossing;

/** One catalog invariant for each matching passage. A guard can read observations, never its own required result. */
interface PassageInvariant {
  /** Qualified provenance key used both for discovery and for a refutation. */
  readonly rule: `access:${string}`;
  /** Human-readable discovery text; not used to decide applicability. */
  readonly label: string;
  /** Stable local effect ID, distinct from the predicate it requires. */
  readonly effect: LocalId;
  /** Optional independently observed boolean. An unknown value is not false. */
  readonly when?: Observation;
  /** Predicate that must have a witness for the same passage; never asserted as a fact by this rule. */
  readonly require: Requirement;
}

// Keep catalog effect metadata and executable IR attached to the same declarations.
// Adding another requirement does not require modifying the solver or choosing a builder here.
const invariants: readonly PassageInvariant[] = [
  {
    rule: "access:supportEveryPassage",
    label: "Each passage needs support",
    effect: parseLocalId("support", "/access/effects/support"),
    require: ids.support,
  },
  {
    rule: "access:spanObservedWater",
    label: "A passage over water needs a water-crossing capability",
    effect: parseLocalId("crossing", "/access/effects/crossing"),
    when: ids.overWater,
    require: ids.crossing,
  },
];

/**
 * @param id - One unary observation or requirement predicate, not a membership relation.
 * @param label - Discovery label for a director or pack author.
 * @returns A data-only signature. An evidence adapter, not a symbol registration, evaluates it.
 */
function passagePredicate(id: Observation | Requirement, label: string): SymbolDefinition {
  return { id, kind: "operation", label, signature: { args: [entity], result: boolean } };
}

/**
 * Metadata for one pinned access vocabulary. The types and predicates can be referenced by
 * other settings. The two active invariants are scoped: merely installing this pack must not
 * force unrelated generation sessions to supply an access-area projection.
 */
export const accessPolicySymbols: readonly SymbolDefinition[] = freezeData([
  { id: ids.setting, kind: "setting", label: "Physical access" },
  { id: ids.area, kind: "type", label: "Access area" },
  { id: ids.passage, kind: "type", label: "Passage" },
  {
    id: ids.member,
    kind: "operation",
    label: "Area contains member",
    signature: { args: [entity, entity], result: boolean, relation: { traversal: "direct" } },
  },
  passagePredicate(ids.overWater, "Passage traverses observed water"),
  passagePredicate(ids.support, "Passage is physically supported"),
  passagePredicate(ids.crossing, "Passage permits crossing the water"),
  {
    id: ids.within,
    kind: "operation",
    label: "Entity lies within geometry",
    signature: { args: [entity, { kind: "geometry" }], result: boolean },
  },
  ...invariants.map(
    ({ rule, label, effect }): SymbolDefinition => ({
      id: rule,
      kind: "rule",
      label,
      settings: [ids.setting],
      effects: [{ id: effect, strength: "invariant", replaceable: false }],
    }),
  ),
]);

/**
 * Bind the pack's ordinary rule IR to a request's area without knowing a scene, entity ID or
 * provider. Members must come from a typed, bounded read port. Incomplete membership or a
 * missing observation stays conditional in the standard solver, never a reason to skip work.
 * @param areaRole - Admitted request-local role for the area whose passages are in scope.
 * @returns Detached, deeply immutable catalog programs for the normal rule projection.
 */
export function accessPrograms(areaRole: LocalId): readonly LocalRule[] {
  // Keep the only free name (the area) distinct from the lexical member in its rule.
  // Even an area called "passage" can be used without capturing or renaming the request.
  const binding = parseLocalId(
    areaRole === "passage" ? "accessPassage" : "passage",
    "/access/binding",
  );
  const collection: CollectionTerm = {
    kind: "collection",
    domain: { kind: "collection" },
    owner: areaRole,
    ownerKind: "role",
    via: ids.member,
    type: ids.passage,
  };
  const member: Term = { kind: "variable", domain: entity, binding, path: [], owners: [] };

  /** @param op - Unary predicate to apply to this exact match. @returns A standard boolean IR term. */
  const predicate = (op: Observation | Requirement): Term => ({
    kind: "call",
    domain: boolean,
    op,
    args: [member],
  });

  return freezeData(
    invariants.map(
      ({ rule, effect, when, require }): LocalRule => ({
        id: rule,
        binding,
        collection,
        ...(when === undefined ? {} : { guard: predicate(when) }),
        // "invariant" is a catalog protection against overrides. The solver checks it as "hard".
        derive: [{ id: effect, strength: "hard", expression: predicate(require) }],
      }),
    ),
  );
}
