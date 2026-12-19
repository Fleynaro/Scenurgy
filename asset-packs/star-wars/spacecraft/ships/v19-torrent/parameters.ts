import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import { torrentDesign } from "./identity";

const structure = "Folding surfaces",
  pods = "Fixed shoulders",
  cockpit = "Pilot station",
  coatings = "Livery";
/** One admission domain for editor and provider. The airframe stays six metres
 * from its split nose to its drive rims so borrowed occupants keep native scale.
 * @param group - Inspector rollup. @param label - Visible name. @param value - Stock value.
 * @param min - First tick. @param max - Last tick. @param step - Tick size. @param unit - Readout. */
function range(
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  unit = "%",
) {
  return { kind: "range" as const, group, label, value, min, max, step, unit };
}
/** @param group - Inspector rollup. @param label - Feature. @param value - Installed by default. */
const toggle = (group: string, label: string, value = true) => ({
  kind: "toggle" as const,
  group,
  label,
  value,
});
/** @param label - Paint region. @param value - Packed sRGB8 triplet. */
const colour = (label: string, value: number) => ({
  ...range(coatings, label, value, 0, 0xffffff, 1, ""),
  display: "color" as const,
});
const controls = {
  park: range(structure, "Flight → deck", 0, 0, 100),
  dihedral: range(structure, "Flight descent", 59, 52, 68, 1, "°"),
  parkedAngle: range(structure, "Upright angle", 89, 84, 90, 1, "°"),
  reach: range(structure, "Outer foil length", 603, 525, 655, 1, "cm"),
  sweep: range(structure, "Tip rake", 18, -28, 43, 1, "cm"),
  chord: range(structure, "Outboard chord", 100, 79, 111),
  tail: range(structure, "Stabilizer length", 438, 365, 470, 1, "cm"),
  tailAngle: range(structure, "Parked tail lift", 9, 5, 16, 1, "°"),
  stripe: range(structure, "Root paint coverage", 30, 20, 37),
  bars: range(structure, "Recognition bars", 5, 0, 7, 1, ""),
  insignia: toggle(structure, "Republic roundel"),
  tips: toggle(structure, "Tip fairings"),
  hub: range(pods, "Centre to nacelle", 233, 229, 264, 1, "cm"),
  radius: range(pods, "Engine radius", 39, 34, 43, 1, "cm"),
  ribs: range(pods, "Drive flutes", 12, 6, 16, 1, ""),
  vanes: toggle(pods, "Intake cross"),
  driveLight: range(pods, "Engine power", 72, 0, 100),
  astromech: toggle("Astromech berth", "Fit independent astromech", false),
  portWell: toggle("Astromech berth", "Service well on port side", false),
  canopy: range(cockpit, "Open canopy", 0, 0, 82, 1, "°"),
  crown: range(cockpit, "Canopy rise", 66, 63, 73, 1, "cm"),
  seatSlide: range(cockpit, "Seat travel", 0, -6, 7, 1, "cm"),
  seatLift: range(cockpit, "Seat lift", 0, -4, 3, 1, "cm"),
  opacity: range(cockpit, "Glass opacity", 27, 8, 72),
  harness: toggle(cockpit, "Restraint straps"),
  detailedCockpit: toggle(cockpit, "Detailed cockpit", false),
  switches: range(cockpit, "Switch rows", 4, 2, 6, 1, ""),
  consoleLight: range(cockpit, "Instrument power", 81, 0, 100),
  hull: colour("Ivory paint", 0xc2c7c6),
  plate: colour("Repair plates", 0x929caa),
  red: colour("Squadron fields", 0x9e3542),
  gold: colour("Stencil accents", 0xd2ab69),
  rim: colour("Cockpit frames", 0x737b83),
  seat: colour("Seat cushions", 0x584340),
  glass: colour("Glass tint", 0xbd783c),
  glow: colour("Exhaust colour", 0x81c7ff),
  wear: range(coatings, "Panel weathering", 57, 0, 100),
  polish: range(coatings, "Enamel polish", 41, 0, 100),
  detailSeed: range(coatings, "Repair layout", 219, 0, 65535, 1, ""),
};
export type TorrentControls = {
  readonly [K in keyof typeof controls]: (typeof controls)[K]["value"];
};
export type TorrentParameters = TorrentControls & { readonly design: typeof torrentDesign };
const entries = Object.entries(controls);
export const torrentDefaults = Object.fromEntries(
  entries.map(([k, v]) => [k, v.value]),
) as TorrentControls;
export const torrentFields: readonly GalleryField[] = entries.map(([key, { value, ...field }]) => {
  void value;
  return { key, ...field };
});
/** @param source - Sparse artwork controls. @returns A complete admitted edition with no invented fields.
 * Checked gallery domains also reject fractional counts and packed RGB floats. */
export function decodeTorrentParameters(source: unknown): TorrentParameters {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    (Object.getPrototypeOf(source) !== null &&
      Object.getPrototypeOf(source) !== Object.prototype) ||
    ("design" in source && source.design !== torrentDesign)
  )
    throw new ContractFault("InvalidRequirement", "/torrent", "Invalid V-19 Torrent edition");
  const { design, ...raw } = source as Record<string, unknown>;
  void design;
  const admitted = checkedGalleryValues(
    { fields: torrentFields },
    { ...torrentDefaults, ...raw },
  ) as TorrentControls;
  return { ...admitted, design: torrentDesign };
}
