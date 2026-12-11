import { canonicalJson } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type {
  EntityRecord,
  PlanarReservation,
  Proposal,
  WorldEvent,
  WorldHead,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
import {
  houseIds,
  installedRiverHouseSite,
  installedRiverSite,
  riverSiteOffers as offers,
  siteRelations,
  roleDefinition,
} from "./river-site-design";
import type { CompoundRole, SitePair } from "./river-site-design";
import { riverSiteFrame } from "../../reference-surveys/terraced-reach";
import type { SiteRequirements } from "./river-site-requirements";
import { constructRiverSite } from "./river-site-specialists";
import { constructRiverHouseSite } from "./house/river-house-specialist";

export const roles = ["land", "river", "plot", "road"] as const;
const houseRoles = [...roles, "house"] as const;
export const compoundRoles = (withHouse: boolean): readonly CompoundRole[] =>
  withHouse ? houseRoles : roles;
export const siteEntity = (role: CompoundRole, id: DurableId): Omit<EntityRecord, "status"> => ({
  id,
  types: [roleDefinition(role).type],
  design: roleDefinition(role).design,
});
const idsFor = (pair: SitePair) => ({
  land: offers.land,
  river: offers.river,
  plot: pair.plot,
  road: pair.road,
  house: houseIds[pair.key],
});
export const plotBounds = (pair: SitePair) => ({
  min: [pair.westMm / 1000, offers.southMm / 1000] as const,
  max: [(pair.westMm + offers.widthMm) / 1000, offers.northMm / 1000] as const,
});
function claim(
  pair: SitePair,
  witness: string,
  catalog: string,
  revision: number,
): PlanarReservation {
  return {
    id: offers.claim,
    owner: pair.plot,
    obligation: offers.obligation,
    frame: riverSiteFrame,
    bounds: plotBounds(pair),
    witness,
    verifiedRevision: revision,
    catalog,
  };
}
/** Build a single ordinary F11 delta from a viable assignment. No second hidden writer, deferred
 * obligations, resident meshes, or publication of unselected alternatives. The journal rechecks grants. */
export function siteProposal(
  req: SiteRequirements,
  pair: SitePair,
  witness: string,
  head: WorldHead,
): Proposal {
  const ids = idsFor(pair),
    selectedRoles = compoundRoles(req.house !== undefined),
    events: WorldEvent[] = selectedRoles.map((k) => ({
      kind: "Entity.Genesis",
      entity: siteEntity(k, ids[k]),
    }));
  for (const edge of siteRelations(pair, req.house !== undefined))
    events.push({ kind: "Relation.Add", edge });
  events.push({
    kind: "Reservation.Claim",
    reservation: claim(pair, witness, head.catalog, head.revision + 1),
  });
  const bindings = Object.fromEntries(roles.map((k) => [req.ids[k], ids[k]]));
  if (req.house) bindings[req.house.id] = ids.house;
  return { events, bindings };
}
/** A matching World id without its exact catalog/design, active entities, three logical edges and
 * measured reservation cannot reconstruct a published compound. A World query alone is not a mesh. */
export function hasSiteProjection(
  view: WorldView,
  pair: SitePair,
  witness: string,
  catalog: string,
  revision: number,
  withHouse = false,
): boolean {
  const ids = idsFor(pair),
    reserved = view.reservation(offers.claim);
  return (
    compoundRoles(withHouse).every((k) => {
      const actual = view.entity(ids[k]);
      return (
        actual !== undefined &&
        canonicalJson(actual) === canonicalJson({ ...siteEntity(k, ids[k]), status: "live" })
      );
    }) &&
    siteRelations(pair, withHouse).every((edge) =>
      view.relations(edge.from, edge.relation, "out", undefined, 100).some((e) => e.to === edge.to),
    ) &&
    reserved !== undefined &&
    canonicalJson(reserved) === canonicalJson(claim(pair, witness, catalog, revision))
  );
}

/** Read-only cold materialization. Seed, exact catalog/design edition and chosen receipt/claim are
 * sufficient; it neither resubmits a generation command nor inserts geometry into the logical World.
 * The returned revision identifies the immutable read root even if a newer write raced reconstruction. */
export async function restoreRiverSite(journal: WorldJournal, signal: AbortSignal) {
  const { head, view } = journal.snapshot(),
    { catalog } = await installedRiverSite();
  signal.throwIfAborted();
  const saved = view.reservation(offers.claim),
    pair = offers.pairs.find((p) => p.plot === saved?.owner);
  if (
    !saved ||
    !pair ||
    head.catalog !== catalog ||
    !hasSiteProjection(view, pair, saved.witness, catalog, 1)
  )
    return undefined;
  const result = await constructRiverSite(head.seed, signal, true, [pair]);
  if (result.kind !== "Measured") return undefined;
  const placement = result.placements[0];
  return placement && placement.witness === saved.witness
    ? { revision: head.revision, tile: result.tile, water: result.water, placement }
    : undefined;
}

/** The house edition's claim covers this exact terrain/river/lot/path AND the proved cottage.
 * Neither a four-role claim nor a live house entity alone can restore the compound. */
export async function restoreRiverHouseSite(journal: WorldJournal, signal: AbortSignal) {
  const { head, view } = journal.snapshot(),
    { catalog } = await installedRiverHouseSite();
  signal.throwIfAborted();
  const saved = view.reservation(offers.claim),
    pair = offers.pairs.find((p) => p.plot === saved?.owner);
  if (
    !saved ||
    !pair ||
    head.catalog !== catalog ||
    !hasSiteProjection(view, pair, saved.witness, catalog, 1, true)
  )
    return undefined;
  const result = await constructRiverHouseSite(head.seed, signal, true, [pair]);
  if (result.kind !== "Measured") return undefined;
  const placement = result.placements[0],
    house = result.houses[0],
    evidence = result.measures.placements[0];
  return placement && house && evidence?.witness === saved.witness
    ? { revision: head.revision, tile: result.tile, water: result.water, placement, house }
    : undefined;
}
