import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { tieDesign } from "./identity";

const wings = "Solar arrays",
  frame = "Pressure shell",
  cabin = "Cockpit",
  materials = "Finishes",
  accents = "Practicals";
/** One numeric domain drives both the UI and provider admission. Lengths are in
 * metres, not percentages of a hidden 'style'; RGB values are packed sRGB8. */
const n = (
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 0.01,
  unit = "m",
) => ({ group, label, value, min, max, step, unit, kind: "range" as const });
/** @param group - UI section. @param label - Physical channel. @param value - Factory tint. */
const colour = (group: string, label: string, value: number) => ({
  ...n(group, label, value, 0, 0xffffff, 1, ""),
  display: "color" as const,
});
/** @param group - UI section. @param label - Part switch. @param value - Installed by default? */
const flag = (group: string, label: string, value: boolean) => ({
  group,
  label,
  value,
  kind: "toggle" as const,
});
/** Maximum dorsal lid travel in degrees; shared by native and live poses. */
export const tieHatchTravelDegrees = 110;

/** Dorsal hatch and viewport radii are both below the circumscribed 45° face
 * boundary of the spherical pod, even at the smallest admitted pod size.
 * Thus editing either opening independently never intersects the other. */
const fields = {
  height: n(wings, "Overall height", 8.4, 4, 10),
  span: n(wings, "Array centre spacing", 6.35, 5, 8.4),
  chord: n(wings, "Full chord", 6.35, 4.5, 8),
  taper: n(wings, "Tip chord / centre chord", 64, 42, 83, 1, "%"),
  gauge: n(wings, "Rail thickness", 0.12, 0.08, 0.18),
  rim: n(wings, "Border inset", 0.14, 0.09, 0.21),
  spoke: n(wings, "Radial brace width", 0.11, 0.07, 0.18),
  channels: n(wings, "Conductors per sector", 20, 0, 36, 1, ""),
  hub: n(wings, "Hub radius", 0.56, 0.41, 0.75),
  lugs: n(wings, "Hub shoes", 12, 6, 18, 1, ""),
  spar: n(wings, "Spar radius", 0.24, 0.17, 0.3),
  flare: n(wings, "Pylon root height", 1.16, 0.9, 1.38),
  parked: flag(wings, "Deck runners", false),
  radius: n(frame, "Pod radius", 1.19, 1.14, 1.34),
  port: n(frame, "Viewport radius", 0.72, 0.61, 0.77),
  centre: n(frame, "Centre pane radius", 0.29, 0.2, 0.35),
  strut: n(frame, "Mullion width", 0.035, 0.024, 0.054, 0.001),
  hatch: n(frame, "Hatch clear diameter", 0.88, 0.78, 1.04),
  opening: n(frame, "Hatch rotation", 0, 0, tieHatchTravelDegrees, 1, "°"),
  panelCount: n(frame, "Hull divisions", 12, 6, 18, 1, ""),
  hatchGrille: flag(frame, "Hatch vents", true),
  interior: flag(cabin, "Fitted interior", true),
  detailedCockpit: flag(cabin, "Detailed flight instruments", false),
  seatWidth: n(cabin, "Cushion width", 0.48, 0.42, 0.54),
  seatDepth: n(cabin, "Cushion depth", 0.45, 0.4, 0.5),
  seatHeight: n(cabin, "Seat top above deck", 0.44, 0.39, 0.5),
  slide: n(cabin, "Seat travel", 0, -0.06, 0.06),
  padding: n(cabin, "Backrest ribs", 6, 3, 10, 1, ""),
  yokeReach: n(cabin, "Column offset", 0.39, 0.34, 0.47),
  gripSpan: n(cabin, "Grip spacing", 0.45, 0.38, 0.52),
  console: n(cabin, "Instrument shelf height", 0.57, 0.51, 0.62),
  keys: n(cabin, "Controls per bank", 8, 4, 12, 1, ""),
  steps: flag(cabin, "Boarding stirrups", true),
  hullColor: colour(materials, "Pod paint", 0xb2b7bd),
  edgeColor: colour(materials, "Rails and collars", 0x9199a6),
  panelColor: colour(materials, "Collector cells", 0x171920),
  glassColor: colour(materials, "Smoked glass", 0x182431),
  metalColor: colour(materials, "Pylon metal", 0x666d78),
  wallColor: colour(materials, "Interior panels", 0x3a404a),
  seatColor: colour(materials, "Seat vinyl", 0x202329),
  opacity: n(materials, "Window opacity", 42, 4, 88, 1, "%"),
  wear: n(materials, "Paint wear", 18, 0, 100, 1, "%"),
  gloss: n(materials, "Lacquer gloss", 43, 0, 100, 1, "%"),
  signalColor: colour(accents, "Instrument LEDs", 0xff2741),
  lampColor: colour(accents, "Work lights", 0xd7f3ff),
  signal: n(accents, "Instrument intensity", 68, 0, 100, 1, "%"),
  lamp: n(accents, "Cabin illumination", 48, 0, 100, 1, "%"),
};
export type TieControls = { readonly [K in keyof typeof fields]: (typeof fields)[K]["value"] };
export type TieParameters = TieControls & { readonly design: typeof tieDesign };
const names = Object.keys(fields) as (keyof TieControls)[];
export const tieDefaults = Object.fromEntries(
  names.map((k) => [k, fields[k].value]),
) as TieControls;
export const tieFields: readonly GalleryField[] = names.map((key) => {
  const { value, ...field } = fields[key];
  void value;
  return { key, ...field };
});
/** @param input - Sparse edits or complete detached design. @returns A new,
 * bounded recipe. Reject invalid assignments rather than silently fixing them. */
export function decodeTieParameters(input: unknown, design = tieDesign): TieParameters {
  const reject = (key: string): never => {
    throw new ContractFault("InvalidRequirement", "/tie/" + key, "Invalid TIE/ln parameter");
  };
  if (!input || typeof input !== "object" || Array.isArray(input)) return reject("");
  const raw = input as Record<string, unknown>;
  for (const name of Object.keys(raw))
    if (name === "design" ? raw[name] !== design : !Object.hasOwn(fields, name)) reject(name);
  const out: Record<string, number | boolean> = {};
  for (const k of names) {
    const f = fields[k],
      v = Object.hasOwn(raw, k) ? raw[k] : f.value;
    if (f.kind === "toggle") {
      if (typeof v !== "boolean") return reject(k);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < f.min ||
      v > f.max ||
      (f.step === 1 && !Number.isInteger(v))
    )
      return reject(k);
    out[k] = v;
  }
  return { ...(out as TieControls), design };
}
