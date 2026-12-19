import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { garagePlan,decodeGarage, type Garage } from "./parameters";
import { surveyGarages } from "./survey";
import { garageSubstances } from "./finishes";
export { decodeGarage, type Garage, surveyGarages, garageSubstances };
export { garagePins, garagePlan } from "./parameters";
export { garagePalette } from "./finishes";

/** Registered semantic vocabulary includes optional repairs and pressed relief.
 * Discoverability never depends on which sample is rendered first. */
export const garages = {
  id: "garages",
  type: "GarageRow",
  label: "Courtyard garages",
  parts:
    "GarageBay Foundation ExteriorWall CladdingRib WallPier DoorLintel DoorJamb GarageGate GateAngle StrapHinge HingeWeld HingePin GarageLatch PullBracket DoorHandle NumberPlate WicketStile WicketRail StampedCorner GateRib WeldedPatch OxideRun VentGrille VentSlat GableWall RoofPlane Bargeboard VerticalStud RoofRib RoofRidge ShedRoof Spandrel VentPipe VentCap".split(
      " ",
    ),
  decode: decodeGarage,
  survey: surveyGarages,
  access:(p:Garage)=>{
    if(!p.interior)return;
    const plan=garagePlan(p);
    return {doorWidth:plan.clear,doorHeight:plan.gateHeight,wallThickness:p.gauge};
  },
  substances: garageSubstances,
} satisfies ShellFamily<Garage>;

/** Static bay partitions with closed leaves or explicit open frames. */
export class GarageBuilder extends ShellBuilder<Garage> {
  constructor(packageDigest: string) {
    super(packageDigest, garages);
  }
}
/** @param pin - Verified local installation. @returns The native stock provider. */
export const linkGarages = (pin: PackPin) =>
  linkShell(pin, garages, () => new GarageBuilder(pin.digest));
