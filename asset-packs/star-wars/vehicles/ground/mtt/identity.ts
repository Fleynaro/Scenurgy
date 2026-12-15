import { identity } from "../../../shared/deck-vehicle/identity";
/** Catalog-only declarations. Loading the pack must not eagerly tessellate a vehicle. */
export const transport = identity("mtt", {
  hinge: "Hatch bearing",
  tray: "Loading platform",
  cradle: "Loading guide rail",
  throat: "Cargo recess",
  stop: "Limit stop",
  socket: "Panel fastener",
  bridge: "Dorsal housing",
  brow: "Upper brow",
  hatch: "Inclined front hatch",
  badge: "Relief inlay",
  shell: "Transport hull",
  skirt: "Rear side skirt",
  rear: "Stern enclosure",
  shield: "Flared shoulder",
  pod: "Forebody cheek",
  porthole: "Recessed opening",
  fender: "Forward cheek fairing",
  runner: "Ground runner",
  column: "Vertical bracing",
  slit: "Upper glass strip",
  undercroft: "Recessed underbody",
  rib: "Service band",
  latch: "Access plate",
});
export const mttSymbols = transport.symbols;
