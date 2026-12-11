import { defineRule, ensureExists, entity, require, scope } from "@scenurgy/rule-sdk";

const source = "asset-packs/settlement/semantics/rules/circulation.rules.ts";
export const circulationSetting = "circulation:setting";
const settings = [circulationSetting];
/** Scope goals name the required use. Two requests can be satisfied by the same named
 * supplier only when the existing role and its directed obligations really cover both. */
export const circulationUses = [
  { goal: "provideShelter", use: "shelter", type: "Shelter", label: "covered accommodation" },
  {
    goal: "provideUpperAccess",
    use: "upperAccess",
    type: "Shelter",
    label: "an enclosure with access to its upper level",
  },
  {
    goal: "provideEntrance",
    use: "approachable",
    type: "Shelter",
    label: "an enclosure with an accessible approach",
  },
  {
    goal: "provideBuildableSite",
    use: "sited",
    type: "Shelter",
    label: "a building on an assigned parcel",
  },
  { goal: "providePassage", use: "passage", type: "Run", label: "a level pedestrian passage" },
  {
    goal: "provideCrossing",
    use: "crossesWater",
    type: "Run",
    label: "a passage crossing measured water",
  },
  { goal: "provideParcel", use: "parcel", type: "Parcel", label: "a dry supported parcel" },
  { goal: "provideAscent", use: "ascent", type: "Ascent", label: "a physical ascent" },
] as const;
export const q = (name: string) => "circulation:" + name;
const needs = [
  {
    activity: "upperAccess",
    type: "Ascent",
    relation: "ascentIn",
    ownerArgument: 1,
    label: "An upper level needs a traversable ascent",
  },
  {
    activity: "approachable",
    type: "Run",
    relation: "continues",
    ownerArgument: 1,
    label: "An accessible entrance needs a continuous approach",
  },
  {
    activity: "sited",
    type: "Parcel",
    relation: "restsOn",
    ownerArgument: 0,
    label: "An assigned building needs a supporting parcel",
  },
] as const;
export const circulationRules = [
  ...circulationUses.map(({ goal, use, type, label }) => {
    const slot = ensureExists(q("needed." + use), q(type), { reuse: "new", via: q(use) });
    return defineRule({
      id: q("derive." + goal),
      name: "Provide " + label,
      description: "Find a supplier for " + label + " inside the requested scope.",
      source,
      settings,
      match: scope(q(goal)),
      then: [slot, require("use", q(use), slot)],
    });
  }),
  ...needs.map(({ activity, type, relation, ownerArgument, label }) => {
    const owner = entity("owner", q("Shelter"), { operation: q(activity) });
    const slot = ensureExists(q("needed." + relation), q(type), {
      owner,
      via: q(relation),
      ownerArgument,
      reuse: "bind-compatible",
    });
    const edge =
      ownerArgument === 0
        ? require("join", q(relation), owner, slot)
        : require("join", q(relation), slot, owner);
    return defineRule({
      id: q("derive." + relation),
      name: label,
      description:
        label + ". An explicitly assigned compatible participant can cover this requirement.",
      source,
      settings,
      match: owner,
      then: [slot, edge],
    });
  }),
];
