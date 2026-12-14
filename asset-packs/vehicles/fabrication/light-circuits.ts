/** Stable electrical groups. Human labels are neither dispatch keys nor IDs.
 * A red cover is not necessarily a lamp (buckles, switches, levers, passive
 * reflectors and the model cars on a trailer all reuse illuminated stock). */
export const circuits = {
  headlights: "Headlights",
  high: "Upper headlamp",
  auxiliary: "Auxiliary driving lights",
  fog: "Fog lights",
  running: "Running lights",
  rear: "Tail / brake lights",
  rearBar: "Rear light bar",
  reverse: "Reversing lights",
  left: "Left turn signals",
  right: "Right turn signals",
  markers: "Clearance lights",
  roof: "Roof lights",
  deck: "Deck lights",
  warning: "Warning lights",
  beacon: "Beacon",
  instruments: "Instrument lighting",
  console: "Console display",
  route: "Route displays",
  cabin: "Cabin lights",
  table: "Table lights",
  boarding: "Boarding lights",
  buttons: "Request indicators",
  exits: "Exit markers",
  navigation: "Navigation lights",
  taxi: "Taxi lights",
  wing: "Wingtip strobes",
  railTail: "Rear markers",
} as const;

export type Circuit = keyof typeof circuits;

/** @param type - The builder's registered part type, without its namespace.
 * @param part - Original component occurrence before any optional fracture.
 * @param finish - Local coating, already checked against the powered palette.
 * @returns Only installed luminous surfaces. Material is relevant to the use
 * of a lens, e.g. red and white projectors on opposite ends of the same car.
 * The named suffixes below are structural IDs written by the fabrication
 * routines. Never classify the handedness of a yawed trailer by world X. */
export function circuit(type: string, part: string, finish: string): Circuit | undefined {
  switch (type) {
    case "Projector":
    case "Headlamp":
      if (finish === "red") return "rear";
      return part.endsWith(".high.lens") ? "high" : "headlights";
    case "LampLens":
      if (finish === "red") return "rear";
      if (finish === "amber") return "markers";
      return part.endsWith("Spot.lens") ? "auxiliary" : "headlights";
    case "RunningLight":
      // On a strip-only motorcycle this band IS the primary headlamp.
      return finish === "lamp" ? "headlights" : "running";
    case "LightBar":
      if (finish === "red") return "rearBar";
      return part.endsWith(".roof.bar") ? "roof" : "running";
    case "RoofLamp":
      return "roof";
    case "FogLamp":
      return "fog";
    case "BrakeLamp":
    case "StopLamp":
      return "rear";
    case "TailLamp":
      return part.startsWith("train.") ? "railTail" : "rear";
    case "ReverseLamp":
    case "ReversingLight":
      return "reverse";
    case "DirectionIndicator":
    case "MirrorIndicator":
    case "Indicator":
      if (/\.(?:left|lampL\.|mirrorL\.)/u.test(part)) return "left";
      if (/\.(?:right|lampR\.|mirrorR\.)/u.test(part)) return "right";
      return;
    case "SideMarker":
    case "RoofMarker":
      return "markers";
    case "Light":
      if (finish === "blue") return "warning";
      if (finish === "amber") return "deck";
      return;
    case "Beacon":
      return "beacon";
    case "WarningLamp":
      return "warning";
    case "DashDisplay":
      return part.endsWith(".centreStack") ? "console" : "instruments";
    case "InstrumentDial":
    case "Gauge":
    case "GaugeNeedle":
    case "Readout":
    case "Display":
    case "Instrument":
      return "instruments";
    case "NumberBoard":
    case "RouteNumber":
    case "DestinationName":
      return "route";
    case "CabinLamp":
    case "CeilingLamp":
    case "CeilingLight":
      return "cabin";
    case "TableLamp":
      return "table";
    case "StepLamp":
    case "DoorIndicator":
      return "boarding";
    case "SignLegend":
    case "DoorButton":
    case "StopButton":
    case "CardReader":
      return "buttons";
    case "ExitMarker":
      return "exits";
    case "NavigationLight":
      return "navigation";
    case "TaxiLight":
      return "taxi";
    case "TipStrobe":
      return "wing";
    default:
      return;
  }
}
