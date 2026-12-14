import { freezeData } from "@scenurgy/contracts";
import type { SiteForm, SiteLayer, SiteLink } from "../site/model";
import type { SiteGoal } from "../site/sketch";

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
export function siteApproach(
  offer: Pick<SiteStock, "entrance" | "useApproach"> & { readonly services: readonly string[] },
  requested: string,
  uses: Iterable<string>,
): boolean {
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
export const siteType = (id: string) =>
  id.includes(":") ? id : "site:" + id.slice(0, 1).toUpperCase() + id.slice(1);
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
/** Positive scope and role implications. Service edges can already be supplied by an
 * authored pair. The physical checker decides whether the ordered pair is usable. */
export const servicePairs = freezeData([
  { parent: "work", dependency: "rest" },
  { parent: "trade", dependency: "light" },
  { parent: "gather", dependency: "rest" },
  { parent: "landing", dependency: "light" },
] as const);
