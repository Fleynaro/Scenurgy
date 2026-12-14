import { defineRule, entity, ensureExists, require, scope } from "@scenurgy/rule-sdk";
import { floorPolicy as p } from "../layout-vocabulary";

const source = "asset-packs/interior/semantics/rules/seated-work.rules.ts";
const surface = ensureExists("layout:surfaceForWork", p.surface, { via: p.seatedUse });
/** A request specifies a use. An authored surface with that use can already cover the slot. */
export const provideSurface = defineRule({
  id: p.provideSurface,
  label: "Seated work requires a usable surface",
  name: "Provide a surface for seated work",
  description:
    "A seated-work request needs a work surface equipped for that activity. A surface already designated for seated use can fill this role.",
  source,
  match: scope(p.seatedWork),
  then: [surface, require("use", p.seatedUse, surface)],
});

const station = entity("station", p.surface, { operation: p.seatedUse });
const seat = ensureExists("layout:seatForUse", p.seating, { owner: station, via: p.assigned });
/** Idle surfaces impose no seating obligation. The assignment is directed at this station. */
export const provideSeat = defineRule({
  id: p.equip,
  label: "Provide seating for a requested use",
  name: "Equip a work surface with seating",
  description:
    "A surface requested for seated use needs seating assigned to that particular surface. An authored assignment can supply the seat.",
  source,
  match: station,
  then: [seat, require("assignment", p.assigned, station, seat)],
});
