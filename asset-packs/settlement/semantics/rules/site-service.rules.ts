import { defineRule, entity, ensureExists, require, scope } from "@scenurgy/rule-sdk";
import { siteType, siteTypes, siteNeed, servicePairs, supportRelation } from "../site-stock";
import type { SiteGoal } from "../../site/sketch";
const source = "asset-packs/settlement/semantics/rules/site-service.rules.ts";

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
} as const satisfies Record<SiteGoal | "surface", readonly [string, string]>;

/** @param goal - Registered service. @returns A single bounded scope-wide demand. */
function supply(goal: SiteGoal | "surface") {
  const resource = serviceNames[goal][1];
  const use = "site:use." + goal;
  const supplier = ensureExists("site:required." + goal, siteType(goal), {
    reuse: "new",
    via: use,
  });
  return defineRule({
    id: "site:supply." + goal,
    label: "supply " + goal,
    name: "Provide " + resource,
    description: `A request for ${resource} needs a role that supplies this use. An explicitly assigned role can fill it. Otherwise the planner derives a role and considers stock that supplies the service.`,
    source,
    match: scope(siteNeed(goal)),
    then: [supplier, require("use", use, supplier)],
  });
}

/** @param parent - Consumer service. @param dependency - Interface needed near this consumer.
 * @returns A directed dependency. The planner can reuse an authored or unassigned supplier. */
function service(parent: SiteGoal, dependency: SiteGoal) {
  const consumer = entity("consumer", siteType(parent), { requestedBy: "site:use." + parent });
  const supplier = ensureExists("site:service." + dependency, siteType(dependency), {
    owner: consumer,
    via: supportRelation,
  });
  const title = serviceNames[parent][0],
    resource = serviceNames[dependency][1];
  return defineRule({
    id: "site:require." + parent + "." + dependency,
    label: "require " + parent + " " + dependency,
    name: `${title} requires ${resource}`,
    description: `A role requested for ${title.toLowerCase()} needs ${resource} within service distance. The request can name its supplier with a directed assignment, or the planner can find one.`,
    source,
    match: consumer,
    then: [supplier, require("assignment", supportRelation, consumer, supplier)],
  });
}

/** A new service uses the same bounded assignment and search policy. No stock identity is inferred. */
export const siteServiceRules = [
  supply("surface"),
  ...siteTypes.map(supply),
  ...servicePairs.map(({ parent, dependency }) => service(parent, dependency)),
];
