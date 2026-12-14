import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeTvTower, type TvTower } from "./parameters";
import { surveyTvTower } from "./survey";
import { substances } from "./finishes";
export { decodeTvTower, type TvTower, surveyTvTower };
export { towerPalette, substances as towerSubstances } from "./finishes";

/** Independent communications structure. No automatic World registration. */
export const tvTower = {
  id: "tv-tower",
  type: "TelevisionTower",
  label: "Television tower",
  parts:
    "TowerBay TowerLeg Foundation BasePlate AnchorNut JointCollar SpliceStrap TieBeam Truss Pier FeederBundle CableClamp LadderRail LadderBracket LadderRung ServicePlatform AccessCover HatchRim PullHandle FloorSlab Baluster Handrail LampPedestal ObstructionBeacon ObservationLantern Spandrel ExteriorWall Window WindowPane WindowFrame WindowSill FairingRib RoofDeck AntennaMast MastSection SpliceBand SectorAntenna AntennaBracket AntennaFeed MicrowaveRelay DrumCasing RadomeLip Radome DrumBack".split(
      " ",
    ),
  decode: decodeTvTower,
  survey: surveyTvTower,
  substances,
  abandonment: (p) => p.grime,
} satisfies ShellFamily<TvTower>;
/** Closed, deterministic shell bound to the selected pack edition. */
export class TvTowerBuilder extends ShellBuilder<TvTower> {
  constructor(packageDigest: string) {
    super(packageDigest, tvTower);
  }
}
/** @param pin - Verified Russia edition. @returns One independently installable tower operation. */
export const linkTvTower = (pin: PackPin) =>
  linkShell(pin, tvTower, () => new TvTowerBuilder(pin.digest));
