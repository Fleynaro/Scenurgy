import { choice, flag, range } from "../fields";

/** Continuous dimensions are target pitches, not counts. A door or wheel cut
 * changes the available run, so each complete run fits an integral number of
 * equal modules. Percentage controls stay local to the admitted opening. */
export const sideGroups = {
  "Side glazing": {
    windowPitch: range("Target window pitch", 1.42, 0.65, 2.3, 0.01, "m"),
    pillarWidth: range("Window posts", 32),
    windowRadius: range("Corner radius", 33),
    windowTrim: choice("Window surrounds", "black", "chrome", "paint"),
    windowBand: choice("Window pillars", "black", "paint", "accent"),
    transom: choice("Opening lights", "none", "upper", "half", "quarter"),
    transomHeight: range("Upper light height", 44),
    curtains: choice("Curtains", "none", "gathered", "drawn"),
    sunFilm: flag("Upper shade strip", false),
    ventLatch: flag("Window catches", true),
  },
  Boarding: {
    doorMechanism: choice("Door movement", "split", "folding", "sliding", "swing"),
    doorOpen: range("Door opening", 0),
    doorGlazing: choice("Door lights", "tall", "split", "high", "solid"),
    doorFinish: choice("Door surrounds", "black", "paint", "accent", "chrome"),
    doorSeal: range("Door gasket width", 42),
    doorHandle: flag("Pull handles", true),
    stepEdge: choice("Step nosing", "rail", "chrome", "rubber"),
    accessRail: flag("Entrance handrails", true),
    doorButton: flag("Request buttons", true),
    stepLamp: flag("Courtesy lights", true),
  },
  "Side paint & trim": {
    livery: choice("Belt design", "sweep", "plain", "waist", "twin", "wave", "sash", "lightning"),
    stripeWidth: range("Belt width", 60),
    stripeRise: range("Belt sweep", 58),
    stripePosition: range("Belt height", 66),
    skirtFinish: choice("Lower skirt", "paint", "accent", "black", "chrome"),
    skirtHeight: range("Skirt height", 32),
    rubRails: range("Side rub rails", 0, 0, 3, 1, ""),
    railFinish: choice("Rub rail finish", "rubber", "chrome", "paint"),
    waistBead: flag("Chrome belt moulding", true),
    archTrim: choice("Wheel arch finish", "rubber", "paint", "chrome", "accent"),
    wheelFlare: range("Wheel arch lip", 36),
    roofGutter: flag("Rain channels", true),
  },
  "Service bays": {
    servicePanels: choice("Lower panels", "plain", "luggage", "fluted"),
    bayPitch: range("Target luggage hatch pitch", 1.28, 0.6, 2.2, 0.01, "m"),
    engineVent: choice("Side cooling grilles", "blades", "none", "vertical"),
    ventSize: range("Vent coverage", 58),
    markerCount: range("Side markers per run", 2, 0, 5, 1, ""),
  },
} as const;

/** A hidden inspector field keeps its value when its parent option changes. */
export const sideWhen = {
  transomHeight: [{ transom: ["upper"] }],
  ventLatch: [{ transom: ["upper", "half", "quarter"] }],
  stripeWidth: [{ livery: ["waist", "twin", "sweep", "wave", "sash", "lightning"] }],
  stripeRise: [{ livery: ["sweep", "wave", "sash", "lightning"] }],
  stripePosition: [{ livery: ["waist", "twin", "sweep", "wave", "lightning"] }],
  skirtHeight: [{ skirtFinish: ["accent", "black", "chrome"] }],
  railFinish: [{ rubRails: [1, 2, 3] }],
  bayPitch: [{ servicePanels: ["luggage"] }],
  ventSize: [{ engineVent: ["blades", "vertical"] }],
} as const;

/** Register only fabricated feature roles. The unit and the panel paths
 * identify instances independently of draw ordering or tessellation. */
export const sideTypes = [
  "RoofPanel",
  "RoofGutter",
  "SideWall",
  "WaistPanel",
  "WheelWell",
  "ArchTrim",
  "Pinstripe",
  "RubRail",
  "SideVent",
  "VentLouvre",
  "SideMarker",
  "LuggageDoor",
  "LuggageLatch",
  "BodyFlute",
  "WindowFrame",
  "WindowSeal",
  "SideWindow",
  "QuarterLight",
  "WindowLatch",
  "WindowPost",
  "Curtain",
  "SunShade",
  "Door",
  "DoorLeaf",
  "DoorSeal",
  "DoorHandle",
  "DoorHinge",
  "DoorButton",
  "DoorGlass",
  "StepWell",
  "StepEdge",
  "StepLamp",
  "GrabRail",
] as const;
