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
  /** Operating this service requires an accessible station even on an open object. */
  readonly useApproach: boolean;
}

/** @param form - Physical recipe. @param services - Supplied interfaces.
 * @param properties - Intrinsic support, openings, operational access and stock dimensions.
 * @returns The pack offer; a passive object reserves no approach by default. */
function stock(
  form: SiteForm,
  services: readonly SiteGoal[],
  properties: Partial<Omit<SiteStock, "form" | "services">> = {},
): SiteStock {
  return {
    form,
    services,
    width: 1,
    depth: 1,
    maxFloors: 1,
    floors: 1,
    water: false,
    entrance: false,
    useApproach: false,
    ...properties,
  };
}
export const siteStock = freezeData([
  stock("house", ["shelter"], { width: 3, depth: 3, maxFloors: 3, entrance: true }),
  stock("hall", ["shelter", "gather"], {
    width: 5,
    depth: 3,
    maxFloors: 4,
    floors: 2,
    entrance: true,
  }),
  stock("tower", ["shelter"], { width: 3, depth: 3, maxFloors: 12, floors: 5, entrance: true }),
  stock("tent", ["shelter"], { entrance: true }),
  stock("stall", ["trade"], { useApproach: true }),
  stock("pad", ["landing"], { width: 5, depth: 5, useApproach: true }),
  stock("tree", ["shade"]),
  stock("lamp", ["light"]),
  stock("bench", ["rest"], { useApproach: true }),
  stock("well", ["waterSource"], { useApproach: true }),
  stock("rock", []),
  stock("boat", ["moor"], { water: true, useApproach: true }),
  stock("table", ["work"], { useApproach: true }),
  stock("seat", ["rest"], { useApproach: true }),
  stock("bed", ["sleep"], { useApproach: true }),
  stock("shelf", ["storage"], { useApproach: true }),
  stock("room", ["shelter"], { width: 3, depth: 3, entrance: true }),
  stock("cave", ["explore"], { width: 3, depth: 3, entrance: true }),
]);
/** @param offer - Registered support and port contract. @param requested - Declared role type.
 * @param uses - Additional required interfaces. @returns Whether this realization consumes
 * an approach by itself. An explicit transport link can also require one on any endpoint. */
export function siteApproach(offer: SiteStock, requested: string, uses: Iterable<string>): boolean {
  const active = new Set([requested, ...uses]);
  return (
    offer.entrance ||
    (offer.useApproach && offer.services.some((goal) => active.has(siteType(goal))))
  );
}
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
  match: { kind: "role" as const, type: siteType(parent), requestedBy: "site:use." + parent },
  slot: {
    owner: "owner" as const,
    key: "site:service." + dependency,
    type: siteType(dependency),
    reuse: "bind-compatible" as const,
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

/** Reader-facing names for service interfaces. These are presentation metadata outside the
 * content-addressed rule artifact. The program still supplies the dependency direction and
 * slot type, and a new compatible provider enters through its ordinary catalog registration. */
const serviceNames = {
  surface: ["Ground support", "a surveyed ground surface"],
  shelter: ["Shelter", "shelter"],
  trade: ["Trade", "a place to trade"],
  rest: ["Rest", "a place to rest"],
  work: ["Work", "a work surface"],
  gather: ["Gathering", "a gathering place"],
  landing: ["Landing", "a landing area"],
  storage: ["Storage", "storage space"],
  sleep: ["Sleeping", "a place to sleep"],
  light: ["Lighting", "a light source"],
  shade: ["Shade", "shade"],
  waterSource: ["Water supply", "a water source"],
  explore: ["Exploration", "a place to explore"],
  moor: ["Mooring", "a mooring place"],
} as const satisfies Partial<Record<SiteGoal | "surface", readonly [string, string]>>;
/** @returns Captions composed from the actual implications. The solver and catalog hash never
 * read them. A future interface without editorial copy still has its manifest label and body. */
export function siteRuleGuide(): Readonly<
  Record<string, { readonly name: string; readonly description: string }>
> {
  const namesByType = new Map(
    Object.entries(serviceNames).map(([goal, names]) => [siteType(goal), names]),
  );
  const guide: Record<string, { name: string; description: string }> = {};
  for (const rule of siteRules) {
    const target = namesByType.get(rule.slot.type);
    if (!target) continue;
    const resource = target[1];
    if (rule.match.kind === "scope") {
      guide[rule.id] = {
        name: "Provide " + resource,
        description: `A request for ${resource} needs a role that supplies this use. An explicitly assigned role can fill it. Otherwise the planner derives a role and considers stock that supplies the service.`,
      };
    } else {
      const parent = namesByType.get(rule.match.type);
      if (parent)
        guide[rule.id] = {
          name: `${parent[0]} requires ${resource}`,
          description: `A role requested for ${parent[0].toLowerCase()} needs ${resource} within service distance. The request can name its supplier with a directed assignment, or the planner can find one.`,
        };
    }
  }
  return guide;
}
