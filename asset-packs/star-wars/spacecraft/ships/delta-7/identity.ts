import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Only this new inspection edition is linked. Old World locks do not acquire
 * an extra provider simply because an artist opened a Models card. */
export const delta7Design = starKey("delta-7-aethersprite-v1");
export const delta7Provider = starKey("delta7Aethersprite");
export const seatPort = starKey("delta7.seatMount"),
  sightPort = starKey("delta7.pilotView");
const labels = {
  keel: "Ventral keel",
  shell: "Dorsal fairing",
  nose: "Nose spar",
  stripe: "Paint inlay",
  seam: "Recess joint",
  skin: "Access hatch",
  fixture: "Fastener",
  frame: "Canopy hoop",
  pane: "Bubble glazing",
  gasket: "Seal",
  hinge: "Lateral hinge",
  bath: "Pilot tub",
  seat: "Pilot seat",
  cushion: "Seat pad",
  restraint: "Harness",
  panel: "Control console",
  instrument: "Instrument",
  lamp: "Indicator",
  conduit: "Actuator",
  button: "Switch",
  control: "Flight grip",
  socket: "Astromech deck",
  ledge: "Removable retainer",
  brace: "Bulkhead",
  spine: "Spine cap",
  vent: "Cooling vent",
  wing: "Delta plane",
  shoulder: "Leading bevel",
  pod: "Engine housing",
  cap: "Collector",
  ring: "Rear annulus",
  rib: "Cooling rib",
  outlet: "Rear recess",
  glow: "Emitter",
  vane: "Vertical fin",
  leg: "Gear strut",
  shoe: "Deck shoe",
  step: "Pedal",
  pad: "Seat back",
  rim: "Well rim",
  blister: "Underwing service fairing",
  wall: "Deck liner",
  bay: "Cable channel",
  trim: "Cutwater trim",
  seal: "Maintenance stamp",
} as const;
export type Role = keyof typeof labels;
export const substances = {
  ivory: "alloy",
  accent: "alloy",
  brass: "alloy",
  steel: "alloy",
  graphite: "alloy",
  shell: "alloy",
  cast: "alloy",
  copper: "alloy",
  dark: "alloy",
  pad: "hand.vinyl",
  glass: "lens",
  red: "lens",
  amber: "lens",
  display: "lens",
  exhaust: "lens",
} as const;
export type Finish = keyof typeof substances;
/** @param role - Class, independent of whether a panel is painted. @returns Qualified type. */
export const kind = (role: Role) => starKey("delta7." + role);
/** @param coat - Intrinsic stock identity. @returns Appearance, never an RGB key. */
export const paint = (coat: Finish) => starKey("delta7-coat." + coat);
const settings = [starKey("galaxy")],
  type = starKey("Starfighter");
export const delta7Symbols: readonly SymbolDefinition[] = [
  {
    id: delta7Design,
    kind: "design",
    label: "Delta-7 Jedi Starfighter",
    aliases: ["Delta-7", "Aethersprite", "Jedi Starfighter"],
    design: { type, edition: "v1" },
    settings,
  },
  {
    id: delta7Provider,
    kind: "provider",
    label: "Delta-7 Aethersprite",
    outputs: [type],
    settings,
  },
  { id: seatPort, kind: "value", label: "Delta-7 pilot seat", settings },
  { id: sightPort, kind: "value", label: "Delta-7 sightline", settings },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "Delta-7 " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (f): SymbolDefinition => ({ id: paint(f), kind: "value", label: "Delta-7 " + f, settings }),
  ),
];
