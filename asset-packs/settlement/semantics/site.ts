import { freezeData } from "@scenurgy/contracts";
import type { OperandSchema, SymbolDefinition } from "@scenurgy/contracts";
import { ruleGuide } from "@scenurgy/rule-sdk";
import {
  siteRoot,
  siteBuilder,
  siteTypes,
  siteType,
  siteStock,
  siteNeed,
  siteRelations,
  siteLayers,
  supportRelation,
  servicePairs,
} from "./site-stock";
import { siteServiceRules } from "./rules/site-service.rules";

/** Replay checks validate individual supplied slots against the declared interface. */
export const siteRules = freezeData(
  siteServiceRules.map(({ constructive }) => {
    if (!constructive.slot) throw new Error("A site service rule must expose its supplier slot");
    return { ...constructive, slot: constructive.slot };
  }),
);
const guide = ruleGuide(siteServiceRules);
/** @returns Immutable discovery metadata from the same executable declarations. */
export function siteRuleGuide() {
  return guide;
}

const number: OperandSchema = { kind: "number" },
  entity: OperandSchema = { kind: "entity" },
  text: OperandSchema = { kind: "text" },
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
  ...siteServiceRules.map((rule) => rule.symbol),
  ...["surface", ...siteTypes].flatMap((goal) => [
    op(siteNeed(goal), "Provide " + goal),
    op("site:use." + goal, "Require " + goal, entity),
  ]),
  op("site:limit", "Cap every implementation of a form or capability", text, number),
  op("site:coverage", "Occupied parcel fraction, inclusive min and max", entity, number, number),
  op("site:count", "Population, inclusive min and max", entity, number, number),
  op("site:density", "Population per hectare, inclusive min and max", entity, number, number),
  op("site:include", "Count named member in population", entity, entity),
  op("site:feature", "Named terrain feature", text, text),
  op("site:area", "Exact dry feature cell count", text, number),
  op("site:featureNear", "Distance between named features at most N cells", text, text, number),
  op("site:by", "Footprint within N steps of named terrain", entity, text, number),
  op("site:away", "Footprint at least N steps from named terrain", entity, text, number),
  op("site:within", "Entire footprint on named terrain", entity, text),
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

/** Authoring definitions supplement short UI labels for the text interpreter.
 * They describe the meaning of individual operands and units. There is no
 * scene recipe here. Admitted IR and independent checks still decide validity. */
export const siteUsage: Readonly<Record<string, string>> = freezeData({
  ...Object.fromEntries(
    siteTypes.flatMap((goal) => {
      const offers = siteStock
        .filter((s) => s.services.includes(goal))
        .map((s) => s.form + " (" + String(s.width) + "×" + String(s.depth) + " cells)");
      const note =
        "Installed implementations: " +
        offers.join(", ") +
        ". The footprint reserves placement space. It does not add an enclosure or contents.";
      return [siteType(goal), siteNeed(goal), "site:use." + goal].map((id) => [id, note]);
    }),
  ),
  "site:limit":
    "Arguments are a stock name or goal such as shelter, and a maximum including inferred stock. Zero prohibits that class of stock.",
  "site:coverage":
    "Lower and upper fraction (0..1) of parcel cells for this population’s foundations. Use a range for flexibility.",
  "site:count":
    "One role stands for a group. Give inclusive positive integer bounds. All ordinary constraints apply to every member. Use site:include(group,member) for a named compatible exception counted towards the total.",
  "site:density":
    "Lower and upper instances per hectare measured on the parcel before exclusions. Requires at least one member. Intersects site:count.",
  "site:feature":
    "Arguments are a fresh name and river, lake, clearing, forest or rock. Named waters are additional to anonymous site:land counts. Use site:area only on dry patches. Feature references use that name as literal text, distances in Manhattan cell steps.",
  "site:setting":
    "Fresh site. New roles use reuse=new. Use functional roles for activities with supporting services. Concrete forms alone supply idle objects. To activate an activity on a specified form, also request the matching site:use operation. All supported additions are hard requirements. Coordinates X increase east, Z south. A cell is indexed from zero.",
  "site:at":
    "Pin the role's horizontal centre to a point in metres at Y=0. Cell (x,z) has centre [(x+0.5)*metresPerCell,0,(z+0.5)*metresPerCell].",
  "site:inside":
    "The complete footprint must fit an inclusive cell range. A volume in metres extends from the first lower cell edge to the last upper edge, with Y from -64 to 256. A polygon constrains occupied cell centres.",
  "site:connect":
    "Require a continuous walkable pedestrian path between the two roles' access points. The third argument is the connection flag 1. Route search can provide bridges. Applies to foot traffic and does not assert vehicle access.",
  "site:network":
    "Undirected graph over role IDs. Every edge requires a pedestrian path between its endpoints.",
  "site:west":
    "First centre west of second by at least the third argument in cell steps (minimum one). Reverse endpoints to express east.",
  "site:north":
    "First centre north of second by at least the third argument in cell steps (minimum one). Reverse endpoints to express south.",
  "site:near": "Maximum Manhattan distance between centres in cell steps.",
  "site:apart": "Minimum Manhattan distance between centres in cell steps.",
  "site:finish":
    "Object-specific period and richness from 0 to 1, hue in degrees from 0 to 360. Higher period means more advanced technology.",
  "site:paint":
    "Cell-constant field with the named channel. A zero explicitly excludes the property. Clearing 1 requires zero forest and rock density. Clearing 0 requires positive forest or rock density. Omitted stations remain unconstrained.",
  "site:servedBy":
    "Directed from service consumer to provider. A declared assignment fills that owner's compatible slot. Supported pairs (consumer, provider) are " +
    servicePairs.map((p) => p.parent + " / " + p.dependency).join(", ") +
    ". Without an explicit assignment, prerequisites are inferred.",
});
