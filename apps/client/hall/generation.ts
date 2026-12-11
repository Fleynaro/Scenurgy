import type { WorldJournal } from "@scenurgy/world";
import { openFiniteLayout, restoreFiniteLayout } from "../composition/finite-layout";
import type { FiniteLayout, FiniteLayoutOptions } from "../composition/finite-layout";
import {
  hallAnchor,
  hallBounds,
  hallContext,
  hallDefinitions,
  hallEdges,
  hallFootprint,
  hallIds,
  hallRoles,
  installedHall,
} from "./design";
import type { HallRole } from "./design";
import { captureHallMeasurements, hallOperations, readHallRequirements } from "./requirements";
import type { HallMeasurements, HallRequirements } from "./requirements";
import { constructHall, surveyHall } from "./specialist";
import type { HallSurvey } from "./specialist";

export { hallDraft, hallIds, hallOps, installedHall } from "./design";
export type { HallDraftOptions } from "./design";
export { surveyHall } from "./specialist";
export type { HallMeasurements, HallSurvey };
export type HallGenerationOptions = FiniteLayoutOptions<HallMeasurements>;

type HallBuild = NonNullable<Awaited<ReturnType<typeof constructHall>>>;
const layout: FiniteLayout<HallRole, HallRequirements, HallMeasurements, HallBuild> = {
  install: installedHall,
  context: hallContext,
  scope: hallBounds,
  keys: hallRoles,
  offers: {
    hall: {
      id: hallIds.hall,
      types: [hallDefinitions.hall.type],
      design: hallDefinitions.hall.design,
    },
    stair: {
      id: hallIds.stair,
      types: [hallDefinitions.stair.type],
      design: hallDefinitions.stair.design,
    },
    apron: {
      id: hallIds.apron,
      types: [hallDefinitions.apron.type],
      design: hallDefinitions.apron.design,
    },
  },
  relations: hallEdges,
  reservation: {
    id: hallIds.claim,
    owner: hallIds.hall,
    obligation: hallIds.obligation,
    frame: hallAnchor.frame,
    bounds: hallFootprint,
  },
  maxNodes: 32,
  maxValues: 3,
  read: readHallRequirements,
  capture: captureHallMeasurements,
  operations: hallOperations,
  construct: constructHall,
  survey: surveyHall,
  measure: (actual) => ({
    witness: actual.witness,
    clearWidthM: actual.route.clearWidthM,
    headroomM: actual.route.headroomM,
  }),
  meets: (req, m) => req.clearWidthM <= m.clearWidthM && req.headroomM <= m.headroomM,
};

/** Same public existing hall edition, now selecting the reusable finite layout host. */
export const hallGeneration = (journal: WorldJournal, options: HallGenerationOptions = {}) =>
  openFiniteLayout(journal, layout, options);
/** Preserve save and witness semantics; only the common recovery machinery moved. */
export const restoreHall = (journal: WorldJournal, signal: AbortSignal) =>
  restoreFiniteLayout(journal, layout, signal);
