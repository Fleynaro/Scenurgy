import { buildCottageShell } from "../../cottage/builder";
import { verifyCottageShell } from "../../cottage/verify";
import { cottageShellVersion } from "../../cottage/profile";
import { buildHallShell, hallShellVersion, verifyHallShell } from "../../hall-shell";
import { buildHallStair, hallStairVersion, verifyHallStair } from "../../hall-stair";
import { planParcelSite, verifyParcelSite, parcelSiteVersion } from "../../parcels/parcel-site";
import { crossingDeckProfile } from "../../crossing-deck";
import { measurePassageSurface } from "../access/geometry/passage-surface";
import {
  realizeSpanningDeck,
  realizeSupportedPavement,
  spanningDeckAccessVersion,
  supportedPavementAccessVersion,
} from "../access/geometry";
import type { ProtectedRect } from "../../infrastructure/ground-approach";
import { gapSquared, levelDatum, type ConstructionSurvey } from "./survey";
import { measuredEnvelope, stripAt } from "./parts";
import type { PartPose, PartProvider, PartSize } from "./parts";

const stripEnvelope = (at: PartPose, size: PartSize) => stripAt(at, size.length, size.width);
const framePose = (
  at: PartPose,
  floorMm: number,
  frame: Parameters<typeof buildHallShell>[0]["frame"],
) => ({
  westMm: at.x,
  floorMm,
  centerZmm: at.z,
  frame,
});
/** Building and paving finish 125 mm above the bearing surface. Verify the complete flat and
 * dry foundation before calling a shell builder. A roof projection is checked separately when
 * fitting every actual horizontal and vertical extent into the director's scope. */
function substrate(
  at: PartPose,
  pad: ProtectedRect,
  survey: ConstructionSurvey,
  signal: AbortSignal,
) {
  if (survey.grid.protected.some((wet) => gapSquared(wet, pad) === 0)) return;
  const ground = levelDatum(survey, pad, signal);
  return ground === undefined ? undefined : framePose(at, ground + 125, survey.grid.frame);
}

const cottage: PartProvider = {
  id: "circulation:gable",
  type: "circulation:Cottage",
  label: "Single-level gabled shell",
  version: cottageShellVersion,
  interfaces: ["circulation:Shelter"],
  cost: 1,
  size: { length: 6000, width: 8000 },
  ports: () => ({ arrival: 0, foundation: 0 }),
  envelope: (at) => stripAt({ x: at.x - 500, z: at.z }, 7000, 9000),
  measure(at, size, survey, signal, observe) {
    const pose = substrate(at, stripEnvelope(at, size), survey, signal);
    if (!pose) return;
    const options = observe ? { observe } : {},
      mesh = buildCottageShell(pose, options),
      proof = verifyCottageShell(pose, mesh, options);
    if (proof.kind !== "Verified") return;
    return {
      ...measuredEnvelope(mesh),
      frame: pose.frame,
      floor: pose.floorMm,
      pose,
      mesh,
      aperture: {
        width: proof.clearWidthMm,
        height: proof.clearHeightMm,
        reach: proof.interiorReachMm,
      },
    };
  },
};

const hall: PartProvider = {
  id: "circulation:loft",
  type: "circulation:Loft",
  label: "Shell with an open stairwell",
  version: hallShellVersion,
  interfaces: ["circulation:Shelter"],
  cost: 2,
  size: { length: 16000, width: 14000 },
  ports: () => ({ arrival: 0, well: 0, foundation: 0 }),
  envelope: (at) => stripAt({ x: at.x - 500, z: at.z }, 17000, 15000),
  measure(at, size, survey, signal, observe) {
    const pose = substrate(at, stripEnvelope(at, size), survey, signal);
    if (!pose) return;
    const options = observe ? { observe } : {},
      mesh = buildHallShell(pose, options),
      proof = verifyHallShell(pose, mesh, options);
    if (proof.kind !== "Verified") return;
    return {
      ...measuredEnvelope(mesh),
      frame: pose.frame,
      floor: pose.floorMm,
      pose,
      mesh,
      aperture: { width: proof.doorWidthMm, height: proof.doorHeightMm, reach: 750 },
    };
  },
};

const flight: PartProvider = {
  id: "circulation:flight",
  type: "circulation:StraightFlight",
  label: "Straight ascent and landing",
  version: hallStairVersion,
  interfaces: ["circulation:Ascent"],
  cost: 1,
  size: { length: 5937.5, width: 1500 },
  ports: () => ({ mount: 0 }),
  envelope: (at, size) => stripEnvelope({ x: at.x + 3000, z: at.z - 3500 }, size),
  measure(at, size, survey, signal, observe) {
    // The mounting origin of this authored flight is the enclosure threshold, not the first
    // riser. Conservatively include the half-millimetre end in the ground query's integer bounds.
    const bounds = this.envelope(at, size),
      pad = { ...bounds, maxXmm: Math.ceil(bounds.maxXmm) };
    const mount = substrate(at, pad, survey, signal);
    const pose = mount && { ...mount, floorMm: mount.floorMm - (at.mounted ? 0 : 125) };
    if (!pose) return;
    const options = observe ? { observe } : {},
      mesh = buildHallStair(pose, options);
    if (verifyHallStair(pose, mesh, options).kind !== "Verified") return;
    return { ...measuredEnvelope(mesh), frame: pose.frame, floor: pose.floorMm, pose, mesh };
  },
};

/** Both techniques advertise a level run. Only independent contact, full bearings and actual
 * water readback establish that a particular run can cross the observed reach. */
function run(span: boolean): PartProvider {
  const build = span ? realizeSpanningDeck : realizeSupportedPavement;
  return {
    id: span ? "circulation:deck" : "circulation:paving",
    type: span ? "circulation:SpanningDeck" : "circulation:Pavement",
    label: span ? "Two-bearing pedestrian deck" : "Continuously supported pavement",
    version: span ? spanningDeckAccessVersion : supportedPavementAccessVersion,
    interfaces: ["circulation:Run"],
    crossesWater: span,
    cost: span ? 2 : 1,
    size: {
      length: span ? crossingDeckProfile.lengthMm : 4000,
      width: span ? crossingDeckProfile.clearWidthMm : 1500,
    },
    ...(span ? {} : { parameters: ["length", "width"] as const }),
    ports: (size) => ({ arrival: 0, departure: size.length }),
    envelope: (at, size) =>
      stripAt(at, size.length, span ? crossingDeckProfile.overallWidthMm : size.width),
    measure(at, size, survey, signal, observe) {
      if (
        !span &&
        survey.grid.protected.some((wet) => gapSquared(stripEnvelope(at, size), wet) === 0)
      )
        return;
      const passage = {
        frame: survey.grid.frame,
        startXmm: at.x,
        endXmm: at.x + size.length,
        centerZmm: at.z,
        minWidthMm: size.width,
      };
      const built = build(passage, survey.access, signal, observe);
      if (built.kind !== "Verified") return;
      const physical = measurePassageSurface(
        passage,
        survey.access,
        built.proof,
        built.mesh,
        signal,
      );
      if (typeof physical !== "object") return;
      return {
        ...measuredEnvelope(built.mesh),
        mesh: built.mesh,
        frame: built.proof.frame,
        floor: built.proof.floorMm,
        run: {
          proof: built.proof,
          start: passage.startXmm,
          end: passage.endXmm,
          z: at.z,
          width: built.proof.clearWidthMm,
          crossesWater: physical.crossesWater,
        },
      };
    },
  };
}

const plot: PartProvider = {
  id: "circulation:surveyPlot",
  type: "circulation:SurveyedPlot",
  label: "Dry level parcel",
  version: parcelSiteVersion,
  interfaces: ["circulation:Parcel"],
  cost: 1,
  size: { length: 16000, width: 16000 },
  parameters: ["length", "width"],
  // The opening belongs to the frontage; the substrate socket is inset by one terrain cell.
  ports: () => ({ arrival: 0, plot: 4000 }),
  envelope: stripEnvelope,
  measure(at, size, survey, signal, observe) {
    signal.throwIfAborted();
    const footprint = stripEnvelope(at, size),
      frame = survey.grid.frame;
    const request = {
      frame,
      sourceDigest: survey.grid.sourceDigest,
      footprint,
      frontage: "-x" as const,
      accessXmm: at.x,
      accessZmm: at.z,
      accessHalfWidthMm: 750,
      minSetbackMm: 0,
      maxReliefMm: 0,
    };
    const options = {
      maxSamples: survey.grid.columns * survey.grid.rows,
      maxProtected: survey.grid.protected.length,
      ...(observe && { observe }),
    };
    const initial = planParcelSite(survey.grid, request, options);
    if (initial.kind !== "Verified") return;
    const proof = verifyParcelSite(survey.grid, request, initial.site, options);
    if (proof.kind !== "Verified") return;
    return {
      frame,
      footprint,
      bottom: proof.minHeightMm,
      top: proof.maxHeightMm,
      floor: proof.site.access.yMm,
      parcel: proof.site,
    };
  },
};

export const constructionParts: readonly PartProvider[] = Object.freeze([
  cottage,
  hall,
  flight,
  run(false),
  run(true),
  plot,
]);
