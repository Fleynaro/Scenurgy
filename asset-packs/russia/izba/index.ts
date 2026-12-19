import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeIzba, type Izba } from "./parameters";
import { surveyIzba, porchAccess } from "./survey";
import { clouding, substances } from "./finishes";
export { decodeIzba, type Izba, surveyIzba };
export { izbaPalette, substances as izbaSubstances } from "./finishes";

/** Declare the full vocabulary, including optional assemblies absent from
 * individual presets. A construction can still be sealed with another host. */
export const izba = {
  id: "izba",
  type: "Izba",
  label: "Timber house · Izba",
  parts:
    "Foundation ExteriorWall Storey TieBeam LogCourse EndGrain SidingBoard CornerPost WallPlate Window WindowPane WindowFrame WindowSill WindowTrim GlazingBar Lintel Shutter ShutterStrap ShutterBatten BrickArch CarvedCrown CarvedMotif CarvedApron WindowBoard Entrance StairTread StairLanding Baluster SpindleBead Handrail DoorJamb DoorLintel EntranceDoor DoorHandle DoorPanel StrapHinge Canopy CanopyBrace CanopyTrim Roof RoofDeck RoofPlane RoofRidge HipRafter GableWall GableBoard Eaves RoofRib Bargeboard Dormer ShedRoof Chimney ChimneyCap VentilationSlot Outshot".split(
      " ",
    ),
  decode: decodeIzba,
  survey: surveyIzba,
  access:porchAccess,
  substances,
  abandonment: clouding,
} satisfies ShellFamily<Izba>;
/** Stateless operation bound to a verified local catalog edition. */
export class IzbaBuilder extends ShellBuilder<Izba> {
  constructor(packageDigest: string) {
    super(packageDigest, izba);
  }
}
/** @param pin - Verified Russia pack edition. @returns One independent provider. */
export const linkIzba = (pin: PackPin) => linkShell(pin, izba, () => new IzbaBuilder(pin.digest));
