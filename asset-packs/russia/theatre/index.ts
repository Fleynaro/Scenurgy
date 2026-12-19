import type { PackPin } from "@scenurgy/contracts";
import { ShellBuilder, linkShell, type ShellFamily } from "../provider";
import { decodeTheatre, type Theatre } from "./parameters";
import { surveyTheatre } from "./survey";
import { substances } from "./finishes";
export { decodeTheatre, surveyTheatre, type Theatre };
export { theatrePalette } from "./finishes";

/** Complete vocabulary of the exterior. An absent fixture has no instance
 * or control but remains a legal symbol in another layout. */
export const theatre = {
  id: "theatre",
  type: "Theatre",
  label: "Theatre",
  parts: [
    "Auditorium",
    "FrontAttic",
    "FlyTower",
    "Wing",
    "Facade",
    "ExteriorWall",
    "Foundation",
    "RoofDeck",
    "RoofPlane",
    "GableWall",
    "Cornice",
    "Parapet",
    "Coping",
    "BeltCourse",
    "AshlarJoint",
    "Pilaster",
    "Fissure",
    "Vent",
    "Louvre",
    "PosterCase",
    "NoticeFrame",
    "Playbill",
    "BillRelief",
    "Medallion",
    "Portico",
    "PorticoBay",
    "FloorSlab",
    "Frieze",
    "StairTread",
    "Pier",
    "Order",
    "Column",
    "Pedestal",
    "Capital",
    "Fillet",
    "Abacus",
    "CapitalLeaf",
    "Volute",
    "Pediment",
    "Dentil",
    "MedallionRay",
    "ReliefLeaf",
    "RoofCrest",
    "StarRelief",
    "Baluster",
    "Handrail",
    "Entrance",
    "Spandrel",
    "EntranceDoor",
    "DoorHandle",
    "DoorMoulding",
    "DoorJamb",
    "DoorPanel",
    "DoorLintel",
    "Keystone",
    "Window",
    "WindowPane",
    "WindowFrame",
    "WindowSill",
    "GlassShard",
    "Mullion",
    "Transom",
    "ShutterBoard",
    "Fanlight",
    "ArchGlass",
    "ArchMoulding",
    "FanlightBar",
    "CanopyLight",
    "WallLight",
    "LampArm",
  ],
  decode: decodeTheatre,
  survey: surveyTheatre,
  access: (p: Theatre) =>
    p.interior ? { doorWidth: 1, doorHeight: 2.1, wallThickness: 0.32 } : undefined,
  substances,
  abandonment: (p: Theatre) => p.glassHaze,
} satisfies ShellFamily<Theatre>;

/** Static installable architecture. Interactive states are Models-owned. */
export class TheatreBuilder extends ShellBuilder<Theatre> {
  /** @param digest - Verified edition hash supplied by the install host. */
  constructor(digest: string) {
    super(digest, theatre);
  }
}
/** @param pin - One validated release. @returns The corresponding shell factory. */
export const linkTheatre = (pin: PackPin) =>
  linkShell(pin, theatre, () => new TheatreBuilder(pin.digest));
