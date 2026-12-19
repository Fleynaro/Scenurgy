import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeBlock, type Block } from "./parameters";
import { survey } from "./survey";
import { substances } from "./finishes";
export { decodeBlock, type Block, survey };
export { palette, substances } from "./finishes";

/** Vocabulary includes optional parts absent from the eight examples. */
export const khrushchyovka = {
  id: "khrushchyovka",
  type: "Khrushchyovka",
  label: "Khrushchyovka",
  parts: [
    "Foundation",
    "ExteriorWall",
    "Roof",
    "RoofDeck",
    "RoofAccess",
    "RoofUpstand",
    "RoofAccessCover",
    "RoofHinge",
    "GableWall",
    "AtticVent",
    "Louvre",
    "RoofPlane",
    "Eaves",
    "RoofRib",
    "RoofRidge",
    "Parapet",
    "Coping",
    "Chimney",
    "VentilationSlot",
    "ChimneyCap",
    "Antenna",
    "AntennaRod",
    "Handrail",
    "Baluster",
    "ResidentialSection",
    "Storey",
    "FoundationVent",
    "BeltCourse",
    "Drainpipe",
    "PipeClip",
    "DrainOutlet",
    "ServicePipe",
    "EndWall",
    "Window",
    "WindowPane",
    "WindowFrame",
    "DoorPanel",
    "WindowSill",
    "Balcony",
    "FloorSlab",
    "BalconyPanel",
    "CornerPost",
    "PanelFold",
    "BalconyGlazing",
    "Canopy",
    "CanopyBrace",
    "Entrance",
    "EntranceDoor",
    "DoorHandle",
    "CanopyTrim",
    "StairLanding",
    "StairTread",
    "DoorJamb",
    "DoorLintel",
    "Intercom",
    "PorchLamp",
    "StairTowerBay",
    "ResidentialBay",
    "PanelJoint",
  ],
  // Reserve the inner width between the swung leaf and the latch jamb.
  access: (p: Block) =>
    p.interior
      ? { doorWidth: p.doorWidth - 0.1, doorHeight: 2.04, wallThickness: 0.29 }
      : undefined,
  decode: decodeBlock,
  survey,
  substances,
  abandonment: (p: Block) => p.glassHaze,
} satisfies ShellFamily<Block>;

/** Stateless builder for walk-up housing. Digest comes from a verified local pin. */
export class KhrushchyovkaBuilder extends ShellBuilder<Block> {
  constructor(packageDigest: string) {
    super(packageDigest, khrushchyovka);
  }
}
/** Open the declared, versioned operation in an independent host. */
export const linkKhrushchyovka = (pin: PackPin) =>
  linkShell(pin, khrushchyovka, () => new KhrushchyovkaBuilder(pin.digest));
