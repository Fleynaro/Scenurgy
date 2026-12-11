import { freezeData } from "@scenurgy/contracts";
import type { SymbolDefinition, OperandSchema } from "@scenurgy/contracts";
import type { SiteForm, SiteLayer, SiteLink } from "./model";
import type { SiteGoal } from "./sketch";

/** Geometry envelopes and service interfaces belong to the installation. The general
 * solver knows only the subtype graph and provider pins. All spans are odd cell counts.
 * A floor count greater than one requires an implementation declaring that capacity. */
export interface SiteStock {
  readonly form: SiteForm;
  readonly services: readonly SiteGoal[];
  readonly width: number;
  readonly depth: number;
  readonly maxFloors: number;
  readonly floors: number;
  readonly water: boolean;
  readonly entrance: boolean;
}

/** @returns One independent implementation contract. Width and depth reserve all projections. */
function stock(
  form: SiteForm,
  services: readonly SiteGoal[],
  width = 1,
  depth = 1,
  maxFloors = 1,
  floors = 1,
): SiteStock {
  return {
    form,
    services,
    width,
    depth,
    maxFloors,
    floors,
    water: form === "boat",
    entrance: true,
  };
}
export const siteStock = freezeData([
  stock("house", ["shelter"], 3, 3, 3),
  stock("hall", ["shelter", "gather"], 5, 3, 4, 2),
  stock("tower", ["shelter"], 3, 3, 12, 5),
  stock("tent", ["shelter"]),
  stock("stall", ["trade"]),
  stock("pad", ["landing"], 5, 5),
  stock("tree", ["shade"]),
  stock("lamp", ["light"]),
  stock("bench", ["rest"]),
  stock("well", ["waterSource"]),
  stock("rock", []),
  stock("boat", ["moor"]),
  stock("table", ["work"]),
  stock("seat", ["rest"]),
  stock("bed", ["sleep"]),
  stock("shelf", ["storage"]),
  stock("room", ["shelter"], 3, 3),
  stock("cave", ["explore"], 3, 3),
]);
export const siteLayers: readonly SiteLayer[] = Object.freeze([
  "water",
  "forest",
  "rock",
  "road",
  "exclude",
  "height",
  "clear",
]);
export const siteRelations: readonly SiteLink["kind"][] = Object.freeze([
  "near",
  "apart",
  "connect",
  "west",
  "north",
]);
export const siteTypes = [...new Set(siteStock.flatMap((row) => row.services))];
/** @param id - A functional interface or a concrete shape family. @returns Catalog type. */
export const siteType = (id: string) => "site:" + id.slice(0, 1).toUpperCase() + id.slice(1);
/** @param form - A registered construction family. @returns The exact operation for the family. */
export const siteBuilder = (form: string) => "site:build." + form;
/** @param goal - The service a director needs in this scope. @returns Its nullary requirement. */
export const siteNeed = (goal: string) => "site:provide." + goal;
/** A required use narrows the declared role, including before constructive
 * expansion. Reuse and concrete domain filtering must see the same obligation. */
export const siteUses = freezeData(
  ["surface", ...siteTypes].map((id) => ({
    operation: "site:use." + id,
    type: siteType(id),
  })),
);
export const siteRoot = "site:Surface";
export const supportRelation = "site:servedBy";
const asRole = "slot";
const child = (parent: SiteGoal, dependency: SiteGoal) => ({
  id: "site:require." + parent + "." + dependency,
  match: { kind: "role" as const, type: siteType(parent) },
  slot: {
    owner: "owner" as const,
    key: "site:service." + dependency,
    type: siteType(dependency),
    reuse: "new" as const,
    satisfiedBy: { operation: supportRelation, ownerArgument: 0 as const },
  },
  require: [{ operation: supportRelation, args: ["owner", asRole] as const }],
});
/** Positive scope and role implications. Service edges can already be supplied by an
 * authored pair. The physical checker decides whether the ordered pair is usable. */
export const servicePairs = freezeData([
  { parent: "work", dependency: "rest" },
  { parent: "trade", dependency: "light" },
  { parent: "gather", dependency: "rest" },
  { parent: "landing", dependency: "light" },
] as const);
export const siteRules = freezeData([
  ...["surface", ...siteTypes].map((goal) => ({
    id: "site:supply." + goal,
    match: { kind: "scope" as const, operation: siteNeed(goal) },
    slot: {
      owner: "scope" as const,
      key: "site:required." + goal,
      type: siteType(goal),
      reuse: "new" as const,
      satisfiedBy: { operation: "site:use." + goal },
    },
    require: [{ operation: "site:use." + goal, args: [asRole] as const }],
  })),
  ...servicePairs.map(({ parent, dependency }) => child(parent, dependency)),
]);
const number: OperandSchema = { kind: "number" },
  entity: OperandSchema = { kind: "entity" },
  geometry: OperandSchema = { kind: "geometry" };
const op = (id: string, label: string, ...args: OperandSchema[]): SymbolDefinition => ({
  id,
  kind: "operation",
  label,
  signature: {
    args,
    result: { kind: "boolean" },
    ...(id === supportRelation && { relation: { traversal: "direct" } }),
  },
});
export const siteSymbols: readonly SymbolDefinition[] = freezeData([
  { kind: "setting", id: "site:setting", label: "Spatial composition" },
  { kind: "type", id: siteRoot, label: "Surveyed ground" },
  { kind: "provider", id: siteBuilder("surface"), label: "Relief and cover", outputs: [siteRoot] },
  ...siteTypes.map((goal) => ({ kind: "type" as const, id: siteType(goal), label: goal })),
  ...siteStock.flatMap((row) => [
    {
      kind: "type" as const,
      id: siteType(row.form),
      label: row.form,
      parents: row.services.map(siteType),
    },
    {
      kind: "provider" as const,
      id: siteBuilder(row.form),
      label: row.form + " geometry",
      outputs: [siteType(row.form)],
    },
  ]),
  ...siteRules.map((rule) => ({
    id: rule.id,
    kind: "rule" as const,
    label: rule.id.slice(5).replaceAll(".", " "),
    effects: [{ id: "construct", replaceable: false, strength: "invariant" as const }],
  })),
  ...["surface", ...siteTypes].flatMap((goal) => [
    op(siteNeed(goal), "Provide " + goal),
    op("site:use." + goal, "Require " + goal, entity),
  ]),
  op("site:resolution", "Metres per cell", number),
  op(
    "site:land",
    "Relief in metres, vegetation fraction, rivers and lakes",
    number,
    number,
    number,
    number,
  ),
  op("site:palette", "Period, richness and hue", number, number, number),
  op("site:finish", "Override period, richness and hue", entity, number, number, number),
  op("site:floors", "Storeys", entity, number),
  op("site:at", "Exact horizontal centre", entity, geometry),
  op("site:inside", "Constrain the complete footprint", entity, geometry),
  op("site:paint", "Constrain sampled cells", { kind: "field" }),
  op("site:course", "Contiguous coverage along a polyline", geometry, { kind: "text" }),
  op("site:network", "Required connections between role IDs", { kind: "graph" }),
  op(supportRelation, "Service provided within use distance", entity, entity),
  ...siteRelations.map((kind) =>
    op("site:" + kind, kind + " in cell steps", entity, entity, number),
  ),
  ...siteLayers.map((layer) => ({
    kind: "fieldChannel" as const,
    id: "site:paint." + layer,
    label: layer,
    fieldChannel: { dimension: "dimensionless" as const, min: 0, max: 1 },
  })),
]);
