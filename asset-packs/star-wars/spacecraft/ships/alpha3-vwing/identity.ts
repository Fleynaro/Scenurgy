import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Opt-in symbols only: neither the historical worker nor World is re-pinned.
 * Port meanings have their own stem; the seat mesh is also a construction type. */
export const nimbusDesign = starKey("alpha3-nimbus-v1"),
  nimbusProvider = starKey("alpha3Nimbus"),
  seatPort = starKey("nimbus-port.seat"),
  eyePort = starKey("nimbus-port.eye");
const labels = {
  keel:"Ventral beam", prow:"Tapered prow", cheek:"Cockpit chine", fairing:"Fairing",
  panel:"Enamel panel", line:"Inset seam", badge:"Roundel", lip:"Leading edge", web:"Engine bridge",
  wheel:"Side bearing", axle:"Hub axle", cap:"Hub cover", spoke:"Radial spoke", rack:"Pivot cradle",
  foil:"Radiator blade", cell:"Heat panel", bolt:"Fastener", hinge:"Hinge", brace:"Diagonal brace",
  pin:"Forward pin", optic:"Light aperture", spine:"Dorsal vane", engine:"Engine jacket",
  rim:"Exhaust rim", louvre:"Cooling rib", well:"Exhaust well", light:"Drive light",
  leg:"Landing strut", pad:"Landing shoe", piston:"Suspension sleeve", foot:"Landing bay",
  tub:"Cockpit well", wall:"Inner bulkhead", sill:"Cockpit seal", frame:"Canopy frame", pane:"Cockpit glass",
  seat:"Pilot cushion", back:"Backrest", rest:"Headrest", seam:"Upholstery rib", belt:"Harness guide",
  pedal:"Pedal", panelBox:"Instrument binnacle", screen:"Display", bezel:"Instrument bezel",
  dial:"Dial face", gauge:"Instrument marking", led:"Indicator", switch:"Rocker switch", grip:"Control grip",
  lever:"Lever arm", rail:"Side console", vent:"Air grille",
};
export type Role = keyof typeof labels;
export const stocks = {
  shell:"alloy", band:"alloy", trim:"alloy", steel:"alloy", panel:"alloy", dark:"alloy",
  black:"alloy", marker:"alloy", fabric:"hand.vinyl", glass:"lens", cyan:"lens", amber:"lens", glow:"lens",
} as const;
export type Finish = keyof typeof stocks;
/** @param role - Construction meaning, independent of shape or livery. */
export const kind = (role: Role) => starKey("nimbus." + role);
/** @param coat - Stable intrinsic finish independent of lamp power. */
export const paint = (coat: Finish) => starKey("nimbus-coat." + coat);
const settings = [starKey("galaxy")], type = starKey("Starfighter");
export const nimbusName = "Alpha-3 Nimbus-class V-wing";
export const nimbusSymbols: readonly SymbolDefinition[] = [
  { id:nimbusDesign, kind:"design", label:nimbusName, aliases:["V-wing","Alpha-3 V-wing","Nimbus"], design:{type,edition:"v1"},settings },
  { id:nimbusProvider, kind:"provider", label:nimbusName,outputs:[type],settings },
  { id:seatPort, kind:"value", label:"Nimbus seat datum",settings },
  { id:eyePort, kind:"value", label:"Nimbus pilot viewpoint",settings },
  ...(Object.keys(labels) as Role[]).map((r):SymbolDefinition=>({id:kind(r),kind:"type",label:"Nimbus "+labels[r],settings})),
  ...(Object.keys(stocks) as Finish[]).map((c):SymbolDefinition=>({id:paint(c),kind:"value",label:"Nimbus "+c,settings})),
];
