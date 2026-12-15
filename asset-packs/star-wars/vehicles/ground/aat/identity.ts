import { identity } from "../../../shared/deck-vehicle/identity";
/** Label the exterior separately from the new room stock. A click on the
 * handle or inside liner resolves to the moving lid, never to its coaming. */
export const family = identity("aat", {
  hull: "Lower hull",
  skirt: "Flared skirt",
  crown: "Upper enclosure",
  spine: "Centre housing",
  trim: "Exterior moulding",
  pod: "Side fairing",
  mast: "Roof mast",
  base: "Lower shell",
  rim: "Fixed coaming",
  hinge: "Roof pivot",
  hatch: "Roof hatch",
  handle: "Grip",
  seal: "Lid seal",
  deck: "Floor",
  stair: "Step",
  lining: "Room lining",
  strut: "Frame",
  chair: "Seat",
  rest: "Armrest",
  pad: "Cushion",
  dash: "Console",
  display: "Instrument panel",
  rail: "Handrail",
});
export const aatSymbols = family.symbols;
