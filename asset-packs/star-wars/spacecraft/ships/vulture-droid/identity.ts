import { identity } from "../../../shared/deck-vehicle/identity";
/** No dynamic geometry on the catalog discovery path. */
export const droid = identity("vulture", {
  vane: "Split wing lobe",
  edge: "Wing edge",
  wing: "Centre airfoil",
  pod: "Wing housing",
  cowling: "Dorsal ovoid",
  mark: "Forehead inlay",
  root: "Wing bridge",
  belly: "Ventral fairing",
  well: "Wing recess",
  rib: "Panel break",
  disc: "Hub cover",
});
export const vultureDroidSymbols = droid.symbols;
