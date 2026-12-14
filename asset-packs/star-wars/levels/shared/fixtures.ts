import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { symbol as hall } from "../jedi-temple/halls/identity";
import { symbol as tower } from "../jedi-temple/towers/identity";
import { key as deck } from "../venator/passages/identity";
import { key as station } from "../death-star/station/identity";
import { palaceKinds, palaceType } from "../../props/theed-palace/identity";
import { handKinds, handType } from "../../props/invisible-hand/identity";
import {
  bridgeFittingKinds,
  bridgeFittingType,
} from "../../props/invisible-hand/command-bridge-fittings/identity";

// This catalog describes physical *occurrences*, not a list of cards or
// strings to search inside part IDs. A LevelAssembly can namespace, rotate
// and instance any number of these subtrees without changing the projection.
// A seat can itself be supplied inside a workstation, independently of it.
const freestanding = new Set([
  hall("part.chair"),
  tower("part.seat"),
  ...palaceKinds.filter((k) => k !== "sconce").map(palaceType),
  ...handKinds.map(handType),
  ...bridgeFittingKinds.filter((k) => k !== "bridge-pendant").map(bridgeFittingType),
]);
const mounted = new Set([
  hall("part.desk"),
  hall("part.plinth"),
  hall("part.console"),
  hall("part.podium"),
  hall("part.device"),
  hall("part.stack"),
]);
// A repeated mechanical role within a module (seat, cushion,
// back; or table, foot, waist, head) is a *single* physical unit.
const grouped = new Set([deck("part.seat"), station("part.table"), station("part.seat")]);
const rim = deck("part.rim"),
  desk = deck("part.desk"),
  pedestal = deck("part.pedestal");

/** @param construction - Authoritative ancestry of the displayed mesh.
 * @returns Independent finite material domains. A domain is a search
 * limit only. The worker requires an actual path to the drawn floor.
 * Do not use all support ports: columns and stair flights are also seated. */
export function fixturesFor(construction: AssetConstruction) {
  const roots = new Set(
    construction.supports.filter((p) => p.mode === "requiresSupport").map((p) => p.part),
  );
  // A freestanding pedestal table may be authored as sibling feet
  // and a rimmed top. Other desks in the same bay are wall consoles.
  // Only typed siblings share a search area. Contact is still required.
  const rims = new Set(construction.parts.filter((p) => p.type === rim).map((p) => p.parent));
  const platforms = new Map<string, string>();
  for (const p of construction.parts)
    if (p.parent && p.type === desk && rims.has(p.id)) platforms.set(p.parent, p.id);
  const members = new Map<string, string>();
  for (const p of construction.parts) {
    const owner = p.parent ? members.get(p.parent) : undefined;
    if (freestanding.has(p.type) || (mounted.has(p.type) && roots.has(p.id)))
      members.set(p.id, p.id);
    else if (owner) members.set(p.id, owner);
    else if (grouped.has(p.type)) members.set(p.id, p.id);
    else if (p.parent && (p.type === pedestal || p.type === desk)) {
      const domain = platforms.get(p.parent);
      if (domain && (p.type === pedestal || p.id === domain)) members.set(p.id, domain);
    }
  }
  return members;
}
