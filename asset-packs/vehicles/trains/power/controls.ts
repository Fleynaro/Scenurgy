import { choice, flag, range } from "../fields";

/** Controls are shared by car families with the corresponding mechanical
 * interface. Percentages select a feasible value inside the local envelope.
 * No length is read back from a rendered level to size a dependent fitting. */
export const powerGroups = {
  "Driving cab": {
    locoCabLength: range("Cab length", 48),
    locoRadius: range("Front corner radius", 69),
    locoRake: range("Windshield inclination", 37),
    locoCrown: range("Roof shoulder", 66),
    locoSill: range("Window sill", 48),
    locoPanes: choice("Front glazing", "split", "panoramic", "triple"),
    locoTrim: choice("Window trim", "rubber", "chrome", "body"),
    locoWipers: flag("Windshield wipers", true),
    locoVisor: flag("Cab sunshades", true),
    locoMirrors: flag("Wing mirrors", true),
    locoRails: flag("Cab grab irons", true),
    locoSeats: choice("Driver seats", "pair", "left", "right", "centre"),
    locoInstruments: choice("Driving desk", "gauges", "screens", "bare"),
    locoHorns: range("Air horns", 2, 0, 5, 1, ""),
  },
  "Locomotive lights": {
    locoLights: choice("Marker housing", "twin", "single", "blade"),
    locoLampSize: range("Marker size", 56),
    locoSearchlight: flag("High beam", true),
    locoLampTrim: choice("Reflector rim", "chrome", "brass", "black"),
  },
  "Machine room": {
    locoVentStyle: choice("Side vents", "blades", "vertical", "mesh", "sealed"),
    locoVentCount: range("Intakes per side", 4, 1, 9, 1, ""),
    locoVentDepth: range("Intake height", 54),
    locoSlats: range("Slats per intake", 8, 3, 16, 1, ""),
    locoRibs: range("Lower flutes", 4, 0, 10, 1, ""),
    locoWindows: range("Machine room windows", 2, 0, 5, 1, ""),
    locoWindowShape: choice("Engine room glass", "square", "round"),
    locoHatches: flag("Service hatches", true),
  },
  "Hoods & exhaust": {
    hoodPosition: range("Cab location", 45),
    hoodHeight: range("Short hood height", 43),
    hoodWidth: range("Hood width", 53),
    hoodWalkway: flag("Walkway rails", true),
    hoodRailBars: range("Guard rails", 2, 1, 3, 1, ""),
    hoodRadiator: flag("Flared radiator", true),
    locoStacks: range("Exhaust stacks", 2, 1, 4, 1, ""),
    locoStackHeight: range("Exhaust rise", 39),
    locoFans: range("Roof fans", 3, 0, 5, 1, ""),
    locoFanSize: range("Fan diameter", 75),
  },
  "Overhead power": {
    optionalCollector: flag("Fit overhead pickup", false),
    collector: choice("Pickup frame", "diamond", "singleArm", "trolley", "none"),
    collectorCount: range("Current collectors", 2, 1, 2, 1, ""),
    collectorRaised: choice("Raised collectors", "rear", "front", "both", "none"),
    collectorLift: range("Contact rise", 1.25, 0.45, 1.65, 0.05, "m"),
    collectorWidth: range("Contact strip span", 62),
    collectorPaint: choice("Collector paint", "scarlet", "gear", "chrome", "brass"),
    insulatorRings: range("Insulator skirts", 4, 2, 7, 1, ""),
    roofBus: flag("Bus bars", true),
    roofCoolers: range("Ventilation packs", 1, 0, 3, 1, ""),
  },
  "Steam plant": {
    boilerSize: range("Boiler diameter", 62),
    boilerBands: range("Boiler hoops", 5, 0, 10, 1, ""),
    boilerTrim: choice("Boiler hardware", "brass", "chrome", "body", "gunmetal"),
    boilerDomes: range("Domes", 2, 1, 4, 1, ""),
    steamChimney: choice("Stack profile", "flared", "straight", "balloon"),
    steamStackRise: range("Stack height", 58),
    steamPipes: flag("Steam and feed lines", true),
    steamBell: flag("Locomotive bell", true),
    steamDeflectors: flag("Smoke deflectors", false),
    steamPilot: choice("Pilot", "slatted", "plain", "none"),
    driverCount: range("Driving axles", 4, 2, 6, 1, ""),
    driverSize: range("Driving wheel size", 74),
    driverSpokes: range("Spokes", 14, 8, 20, 1, ""),
    driverPaint: choice("Driving wheels", "scarlet", "body", "gear", "accent"),
    driverPhase: range("Crank angle", 35, 0, 355, 5, "°"),
    leadingAxles: range("Leading axles", 1, 0, 2, 1, ""),
    trailingAxles: range("Trailing axles", 1, 0, 2, 1, ""),
    valveGear: flag("Valve linkage", true),
  },
  Tender: {
    bunkerHeight: range("Tank height", 52),
    tenderLoad: choice("Bunker", "coal", "oil", "empty"),
    coalLevel: range("Coal load", 83),
    tenderRibs: range("Tank braces", 6, 0, 12, 1, ""),
    tenderLadder: flag("Rear ladder", true),
  },
} as const;

// Visibility follows the equipment that consumes each value. A hidden field
// retains its choice when a vehicle is replaced and later restored.
const boxes = ["diesel", "electric"];
const hoods = ["shunter", "american"];
const combustion = [...hoods, "diesel"];
const enclosed = [...boxes, ...hoods];
const cabs = [...enclosed, "steam"];
const steam = ["steam"];
const tender = ["tender"];
const traction = ["electric", "emu", "express", "tram"];
const extra = ["metro", "monorail", "maglev", "concept", "commuter"];
const coolers = [...traction, ...extra, "coach", "sleeper", "diner", "doubleDeck"];
const activeVent = { locoVentStyle: ["blades", "vertical", "mesh"] };
const activePickup = { collector: ["diamond", "singleArm", "trolley"] };
/** @param extraWhen - Additional constraints shared by primary and optional
 * roof installations. @returns Equipment applicability in disjunctive form. */
function pickup(extraWhen: Record<string, readonly (number | string | boolean)[]> = {}) {
  return [
    { kind: traction, ...extraWhen },
    { kind: extra, optionalCollector: [true], ...extraWhen },
  ];
}
/** Set the family once for an entire group. The editor also needs more
 * selective rules for nested switches such as hidden vent blades.
 * @param group - One descriptor table. @param kind - Compatible units.
 * @returns Default applicability by field ID, overridden below. */
function fields(group: object, kind: readonly string[]) {
  return Object.fromEntries(Object.keys(group).map((key) => [key, [{ kind }]]));
}
/** Local applicability is expanded over all occupied positions by the parent. */
export const powerVisible = {
  ...fields(powerGroups["Driving cab"], cabs),
  ...fields(powerGroups["Locomotive lights"], cabs),
  ...fields(powerGroups["Machine room"], enclosed),
  ...fields(powerGroups["Hoods & exhaust"], hoods),
  ...fields(powerGroups["Steam plant"], steam),
  ...fields(powerGroups.Tender, tender),
  locoRadius: [{ kind: enclosed }],
  locoRake: [{ kind: enclosed }],
  locoPanes: [{ kind: enclosed }],
  locoWipers: [{ kind: enclosed }],
  locoVisor: [{ kind: enclosed }],
  locoMirrors: [{ kind: enclosed }],
  locoHorns: [{ kind: enclosed }],
  locoInstruments: [{ kind: enclosed }],
  locoVentCount: [{ kind: enclosed, ...activeVent }],
  locoVentDepth: [{ kind: enclosed, ...activeVent }],
  locoSlats: [{ kind: enclosed, ...activeVent }],
  locoWindows: [{ kind: boxes }],
  locoWindowShape: [{ kind: boxes, locoWindows: [1, 2, 3, 4, 5] }],
  hoodRailBars: [{ kind: hoods, hoodWalkway: [true] }],
  locoStacks: [{ kind: combustion }],
  locoStackHeight: [{ kind: combustion }],
  locoFans: [{ kind: combustion }],
  locoFanSize: [{ kind: combustion, locoFans: [1, 2, 3, 4, 5] }],
  optionalCollector: [{ kind: extra }],
  collector: pickup(),
  collectorCount: pickup(activePickup),
  collectorRaised: pickup(activePickup),
  collectorLift: pickup({ ...activePickup, collectorRaised: ["front", "rear", "both"] }),
  collectorWidth: pickup({ collector: ["diamond", "singleArm"] }),
  collectorPaint: pickup(activePickup),
  insulatorRings: pickup(activePickup),
  roofBus: pickup(activePickup),
  roofCoolers: [{ kind: coolers }],
  coalLevel: [{ kind: tender, tenderLoad: ["coal"] }],
};

/** The train catalogue registers these component roles. Repeated instances
 * have separate deterministic occurrence keys and material slots. */
export const powerTypes = [
  "Cab",
  "CabPanel",
  "CabCorner",
  "RoofPanel",
  "CabFloor",
  "Windshield",
  "WindshieldFrame",
  "SideWindow",
  "WindowSeal",
  "Wiper",
  "WiperBlade",
  "Door",
  "DoorHandle",
  "DoorHinge",
  "GrabRail",
  "WingMirror",
  "MirrorGlass",
  "SunVisor",
  "AirHorn",
  "Dashboard",
  "Gauge",
  "Display",
  "Throttle",
  "Seat",
  "SeatCushion",
  "SeatBack",
  "Headrest",
  "Headlamp",
  "Projector",
  "TailLamp",
  "LampHousing",
  "MachineRoom",
  "Hood",
  "RadiatorGrille",
  "VentLouvre",
  "ServiceHatch",
  "Latch",
  "Flute",
  "EngineWindow",
  "Fan",
  "FanBlade",
  "FanGuard",
  "ExhaustStack",
  "GuardRail",
  "GuardPost",
  "Ventilator",
  "Pantograph",
  "Insulator",
  "CollectorArm",
  "Pivot",
  "ContactStrip",
  "BusBar",
  "Boiler",
  "BoilerBand",
  "Dome",
  "Chimney",
  "Smokebox",
  "SmokeboxDoor",
  "DoorDog",
  "Cylinder",
  "Firebox",
  "FireDoor",
  "SteamPipe",
  "Deflector",
  "Bell",
  "Pilot",
  "PilotBar",
  "RunningBoard",
  "LocomotiveFrame",
  "Axle",
  "DrivingWheel",
  "PilotWheel",
  "WheelSpoke",
  "CrankPin",
  "Counterweight",
  "CouplingRod",
  "ConnectingRod",
  "Crosshead",
  "PistonRod",
  "ValveGear",
  "TenderTank",
  "CoalBunker",
  "Coal",
  "OilTank",
  "FillerCap",
  "Ladder",
  "Rung",
  "Brace",
] as const;
