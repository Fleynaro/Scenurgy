import { author, freezeData, parseLocalId } from "@scenurgy/contracts";
import type {
  ConstraintDraft,
  LocalId,
  LocalRule,
  SymbolDefinition,
  Term,
} from "@scenurgy/contracts";

/** Published predicates retain their wire spelling. In particular, the historical word
 * "house" in houseOn is not a runtime test of an object's name, type or chosen builder. */
export const buildingFrontageOps = Object.freeze({
  on: "settlement:houseOn",
  access: "settlement:leadsToDoor",
  width: "settlement:doorWidthAtLeast",
} as const);

const entity = { kind: "entity" } as const;
const boolean = { kind: "boolean" } as const;
const direct = {
  args: [entity, entity],
  result: boolean,
  relation: { traversal: "direct" },
} as const;

/** Immutable published schemas in their original order, including labels. Changing a human
 * label here would also change historical catalog digests. New policy metadata is separate. */
export const buildingFrontageOperations: readonly SymbolDefinition[] = freezeData([
  {
    id: buildingFrontageOps.on,
    kind: "operation",
    label: "Cottage foundation lies entirely on the verified plot",
    signature: direct,
  },
  {
    id: buildingFrontageOps.access,
    kind: "operation",
    label: "Measured ground approach continues through the cottage doorway",
    signature: direct,
  },
  {
    id: buildingFrontageOps.width,
    kind: "operation",
    label: "Minimum unobstructed clear entrance width",
    signature: { args: [entity, { kind: "number", dimension: "length" }], result: boolean },
  },
]);

/** A request declares relations between roles, not coordinates or a materializer. */
export interface BuildingFrontageRoles<Role extends string = string> {
  /** Structure whose support and threshold are in question. */
  readonly building: Role;
  /** The particular parcel that must bear this structure. */
  readonly parcel: Role;
  /** The particular approach required to meet this entrance. */
  readonly approach: Role;
}

/** Explicit local root IDs allow several independent joins in the same request. The
 * compatibility default describes just one join; names do not control rule matching. */
export interface BuildingFrontageRoots {
  readonly foundation: string;
  readonly entrance: string;
  readonly width: string;
}
const originalRoots: BuildingFrontageRoots = Object.freeze({
  foundation: "foundation",
  entrance: "door",
  width: "door-width",
});

/**
 * Explicit hard requirements for an author who requests this particular physical join.
 * This ordinary wire helper also preserves the original checked command and receipt identity:
 * no extra rule, implicit scope, width rounding or differently named hard root is inserted.
 * @param roles - Request-local names, not entity IDs or type selectors.
 * @param minimumDoorWidthM - Requested unobstructed width, in metres. Admission validates
 * the quantity; no reference walker width is imposed on other users or structures.
 * @param roots - Request-unique IDs when composing several joins; omitted for the original wire names.
 * @returns Support, assigned entrance and width constraints in stable wire order.
 */
export function buildingFrontageRequirements(
  roles: BuildingFrontageRoles,
  minimumDoorWidthM: number,
  roots: BuildingFrontageRoots = originalRoots,
): readonly ConstraintDraft[] {
  const building = author.ref(roles.building);
  return freezeData([
    author.require(roots.foundation, buildingFrontageOps.on, building, author.ref(roles.parcel)),
    author.require(
      roots.entrance,
      buildingFrontageOps.access,
      author.ref(roles.approach),
      building,
    ),
    author.require(roots.width, buildingFrontageOps.width, building, {
      value: minimumDoorWidthM,
      unit: "m",
    }),
  ]);
}

/** Intent relations are *not* the measured predicates above. Ground support is not universally
 * required of every building (a floating structure is a counterexample), nor is every road
 * in a region meant to reach every entrance. Only these directed assignments activate rules. */
export const frontagePolicyIds = Object.freeze({
  parcel: "settlement:Plot",
  building: "settlement:GroundedBuilding",
  approach: "settlement:GroundApproach",
  plannedBuilding: "settlement:assignedGroundBuilding",
  assignedApproach: "settlement:assignedEntranceApproach",
  supportRule: "settlement:supportAssignedGroundBuilding",
  accessRule: "settlement:connectAssignedEntranceApproach",
} as const);
const ids = frontagePolicyIds;

/** Both requirements have the same direction convention: the member relies on the owner
 * (building on parcel; frontage approach on its designated entrance). The membership view
 * goes in the opposite direction to make the bounded owner of each read explicit. */
const obligations = [
  {
    owner: "parcel",
    via: ids.plannedBuilding,
    type: ids.building,
    rule: ids.supportRule,
    label: "A ground-assigned building must be supported on its own parcel",
    effect: parseLocalId("foundation", ""),
    op: buildingFrontageOps.on,
  },
  {
    owner: "building",
    via: ids.assignedApproach,
    type: ids.approach,
    rule: ids.accessRule,
    label: "An assigned ground approach must meet its own building entrance",
    effect: parseLocalId("door", ""),
    op: buildingFrontageOps.access,
  },
] as const;

/** Unbound authoring metadata for tools that inspect this policy before a host chooses its
 * active settings. The rule descriptions lack a symbol kind deliberately. Only the scoped
 * registration below turns them into catalog rule symbols. */
export const frontageDeclarations = freezeData({
  requiredTypes: [ids.parcel, ids.approach],
  vocabulary: [
    { id: ids.building, kind: "type", label: "Building requiring support on a parcel" },
    {
      id: ids.plannedBuilding,
      kind: "operation",
      label: "Parcel is assigned a ground-bearing building",
      signature: direct,
    },
    {
      id: ids.assignedApproach,
      kind: "operation",
      label: "Building is assigned an approach to its entrance",
      signature: direct,
    },
  ] satisfies readonly SymbolDefinition[],
  rules: obligations.map(({ rule, effect, label }) => ({
    id: rule,
    label,
    effects: [{ id: effect, replaceable: false, strength: "invariant" as const }],
  })),
});

/**
 * Register only the additive policy for a new installation; old locks must not gain new
 * invariant metadata. Host catalog assembly also supplies the existing Plot, GroundApproach
 * and buildingFrontageOperations once, plus one or more settings of its own choosing.
 * @param settings - Exact setting symbols in which the host opts in. No scene or world name
 * is built into the rules. An empty scope is rejected, never widened to an unscoped policy.
 * @returns Pack-owned new type, intent relations, and invariant discovery records.
 */
export function frontagePolicySymbols(settings: readonly string[]): readonly SymbolDefinition[] {
  if (!settings.length) throw new RangeError("A building frontage policy needs an active setting");
  const scope = [...new Set(settings)].sort();
  return freezeData<readonly SymbolDefinition[]>([
    ...frontageDeclarations.vocabulary,
    ...frontageDeclarations.rules.map(
      ({ id, label, effects }): SymbolDefinition => ({
        id,
        kind: "rule",
        label,
        settings: scope,
        effects,
      }),
    ),
  ]);
}

/**
 * Bind the two independent catalog rules to admitted local role names. The read port must
 * supply the correct World revision, directed membership, candidate and enumeration
 * completeness. The effects require physical predicates; none is published as geometry,
 * inferred from an entity tag, or used to grant write authority.
 * @param roles - Grounded parent roles for the two local collections.
 * @returns Catalog rule IR for the normal scoped LogicalSession, never a builder callback.
 */
export function frontagePrograms(
  roles: Pick<BuildingFrontageRoles<LocalId>, "parcel" | "building">,
): readonly LocalRule[] {
  // Three distinct names suffice to pick a lexical binder clear of both free request roles.
  const spelling = ["member", "frontageMember", "boundMember"].find(
    (name) => name !== roles.parcel && name !== roles.building,
  );
  if (spelling === undefined) throw new Error("Cannot choose a fresh frontage rule binder");
  const binding = parseLocalId(spelling, "");
  const member: Term = { kind: "variable", binding, domain: entity, path: [], owners: [] };
  return freezeData(
    obligations.map(({ owner: role, via, type, rule, effect, op }): LocalRule => {
      const owner = roles[role];
      const reference: Term = { kind: "role", ref: owner, domain: entity, path: [], owners: [] };
      return {
        id: rule,
        binding,
        collection: {
          kind: "collection",
          domain: { kind: "collection" },
          owner,
          ownerKind: "role",
          via,
          type,
        },
        derive: [
          {
            id: effect,
            strength: "hard",
            expression: { kind: "call", domain: boolean, op, args: [member, reference] },
          },
        ],
      };
    }),
  );
}
