import { author, freezeData } from "@scenurgy/contracts";
import type { ConstraintDraft, SymbolDefinition } from "@scenurgy/contracts";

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

/** The host supplies Plot and GroundApproach from its own installation. */
export const frontageVocabulary = freezeData({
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
});
