import { freezeData } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";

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

/** Discoverable signatures for the optional ingress manifest.
 * The historical access symbols and their independent support/water rules retain their own pin. */
export const goalVocabulary: readonly SymbolDefinition[] = freezeData([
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
]);
type Observation = typeof ids.overWater;
type Requirement = typeof ids.support | typeof ids.crossing;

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
export const accessVocabulary: readonly SymbolDefinition[] = freezeData([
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
]);
