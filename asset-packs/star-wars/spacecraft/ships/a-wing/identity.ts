import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Opt-in symbols only: neither the historical worker nor World is re-pinned.
 * Port meanings have their own stem; the seat mesh is also a construction type. */
export const arrowDesign = starKey("alliance-awing-v1"),
  arrowProvider = starKey("allianceAwing"),
  seatPort = starKey("arrow-port.seat"),
  eyePort = starKey("arrow-port.eye");
const labels = {
  keel: "Lower keel",
  prow: "Forked prow",
  cheek: "Cockpit chine",
  fairing: "Dorsal fairing",
  panel: "Enamel panel",
  line: "Inset seam",
  lip: "Leading edge",
  web: "Engine bridge",
  axle: "Pivot pin",
  cap: "Cover",
  rack: "Outboard socket",
  foil: "Stabilizer",
  cell: "Inspection cover",
  bolt: "Fastener",
  hinge: "Hinge",
  brace: "Hoop strut",
  pin: "Outboard light rail",
  optic: "Light aperture",
  spine: "Spine",
  engine: "Engine jacket",
  rim: "Exhaust ring",
  louvre: "Cooling rib",
  well: "Exhaust well",
  light: "Drive light",

  leg: "Landing strut",
  pad: "Landing shoe",
  piston: "Suspension sleeve",
  foot: "Landing bay",
  tub: "Cockpit well",
  wall: "Inner bulkhead",
  sill: "Cockpit seal",
  frame: "Canopy frame",
  pane: "Cockpit glass",
  seat: "Pilot cushion",
  back: "Backrest",
  rest: "Headrest",
  seam: "Upholstery rib",
  belt: "Harness guide",
  pedal: "Pedal",
  panelBox: "Instrument binnacle",
  screen: "Display",
  bezel: "Instrument bezel",
  dial: "Dial face",
  gauge: "Instrument marking",
  led: "Indicator",
  switch: "Rocker switch",
  grip: "Control grip",
  lever: "Lever arm",
  rail: "Side console",
  vent: "Air grille",
};
export type Role = keyof typeof labels;
export const stocks = {
  shell: "alloy",
  band: "alloy",
  trim: "alloy",
  steel: "alloy",
  panel: "alloy",
  dark: "alloy",
  black: "alloy",
  marker: "alloy",
  casing: "alloy",
  legend: "alloy",
  guideGlow: "lens",
  guideGlowAmber: "lens",
  fabric: "hand.vinyl",
  glass: "lens",
  cyan: "lens",
  amber: "lens",
  jade: "lens",
  glow: "lens",
} as const;
export type Finish = keyof typeof stocks;
/** @param role - Construction meaning, independent of shape or livery. */
export const kind = (role: Role) => starKey("arrow." + role);
/** @param coat - Stable intrinsic finish independent of lamp power. */
export const paint = (coat: Finish) => starKey("arrow-coat." + coat);
const settings = [starKey("galaxy")],
  type = starKey("Starfighter");
export const arrowName = "A-wing Fighter";
export const arrowSymbols: readonly SymbolDefinition[] = [
  {
    id: arrowDesign,
    kind: "design",
    label: arrowName,
    aliases: ["A-Wing", "Alliance A-wing", "A-wing Starfighter"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: arrowProvider, kind: "provider", label: arrowName, outputs: [type], settings },
  { id: seatPort, kind: "value", label: "Arrow seat datum", settings },
  { id: eyePort, kind: "value", label: "Arrow pilot viewpoint", settings },
  ...(Object.keys(labels) as Role[]).map(
    (r): SymbolDefinition => ({
      id: kind(r),
      kind: "type",
      label: "A-wing " + labels[r],
      settings,
    }),
  ),
  ...(Object.keys(stocks) as Finish[]).map(
    (c): SymbolDefinition => ({ id: paint(c), kind: "value", label: "A-wing " + c, settings }),
  ),
];
