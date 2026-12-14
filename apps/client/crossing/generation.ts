import type { WorldJournal } from "@scenurgy/world";
import { openFiniteLayout, restoreFiniteLayout } from "../composition/finite-layout";
import type { FiniteLayout, FiniteLayoutOptions } from "../composition/finite-layout";
import {
  crossingClaimBounds,
  crossingContext,
  crossingDefinitions,
  crossingEdges,
  crossingIds,
  crossingRoles,
  crossingScope,
  installedCrossing,
} from "./design";
import type { CrossingRole } from "./design";
import { captureCrossing, crossingOperations, readCrossingRequirements } from "./requirements";
import type { CrossingMeasurements, CrossingRequirements } from "./requirements";
import { constructCrossing, surveyCrossing } from "./specialist";
import type { CrossingSurvey } from "./specialist";

export { crossingDraft, crossingIds, crossingOps, installedCrossing } from "./design";
export type { CrossingDraftOptions } from "./design";
export { surveyCrossing } from "./specialist";
export type { CrossingMeasurements, CrossingSurvey };
export type CrossingGenerationOptions = FiniteLayoutOptions<CrossingMeasurements>;

const offer = (k: CrossingRole) => ({
  id: crossingIds[k],
  types: [crossingDefinitions[k].type],
  design: crossingDefinitions[k].design,
});
const offers = {
  land: offer("land"),
  river: offer("river"),
  west: offer("west"),
  bridge: offer("bridge"),
  east: offer("east"),
};
const streetOffers = [offers.west, offers.east];
type CrossingBuild = NonNullable<Awaited<ReturnType<typeof constructCrossing>>>;
const layout: FiniteLayout<
  CrossingRole,
  CrossingRequirements,
  CrossingMeasurements,
  CrossingBuild
> = {
  install: installedCrossing,
  context: crossingContext,
  scope: crossingScope,
  keys: crossingRoles,
  offers,
  // Both local Street variables are allowed to consider either actual Street. The directed
  // joins, not a name in the draft, force the only consistent pair and choice of bridge.
  compatibleOffers: (k) => (k === "west" || k === "east" ? streetOffers : [offers[k]]),
  relations: crossingEdges,
  reservation: {
    id: crossingIds.claim,
    owner: crossingIds.bridge,
    obligation: crossingIds.obligation,
    frame: crossingScope.frame,
    bounds: crossingClaimBounds,
  },
  maxNodes: 64,
  maxValues: 7,
  read: readCrossingRequirements,
  capture: captureCrossing,
  operations: crossingOperations,
  construct: constructCrossing,
  survey: surveyCrossing,
  measure: (a) => ({
    witness: a.witness,
    clearWidthM: a.route.clearWidthM,
    headroomM: a.route.headroomM,
  }),
  meets: (req, m) => req.widthM <= m.clearWidthM && req.headroomM <= m.headroomM,
};

/** Open the registered finite terrain/river/two-street/deck assembly through the common coordinator. */
export const crossingGeneration = (
  journal: WorldJournal,
  options: CrossingGenerationOptions = {},
) => openFiniteLayout(journal, layout, options);
/** Verify the recovered graph and exact compound evidence before returning transient buffers. */
export const restoreCrossing = (journal: WorldJournal, signal: AbortSignal) =>
  restoreFiniteLayout(journal, layout, signal);
