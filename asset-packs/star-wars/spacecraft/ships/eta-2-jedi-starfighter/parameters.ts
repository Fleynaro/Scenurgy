import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { eta2Design } from "./identity";

const plan = "Planform",
  cockpit = "Flight deck",
  gear = "Hardware",
  paint = "Paint and finish";
/** @param group - Inspector group. @param label - Field caption.
 * @param value - Studio value. @param min - Inclusive lower limit. @param max - Inclusive upper limit.
 * @param step - Slider precision. @param unit - Display only. @returns Admitted field definition. */
const number = (
  group: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  unit = "%",
) => ({ group, label, value, min, max, step, unit, kind: "range" as const });
/** @param label - Material channel. @param value - sRGB8. @returns Packed colour control. */
const tint = (label: string, value: number) => ({
  ...number(paint, label, value, 0, 0xffffff, 1, ""),
  display: "color" as const,
});
/** @param label - Hardware description. @param value - Installed at rest. @returns Editor switch. */
const option = (label: string, value = true) => ({
  group: gear,
  label,
  value,
  kind: "toggle" as const,
});
const fields = {
  length: number(plan, "Overall length", 5.47, 4.6, 6.4, 0.01, "m"),
  span: number(plan, "Wing span", 100, 91, 113),
  forkGap: number(plan, "Forward gap", 100, 78, 120),
  sweep: number(plan, "Outer sweep", 0, -0.15, 0.15, 0.01, "m"),
  depth: number(plan, "Wing depth", 100, 80, 128),
  edgeBevel: number(plan, "Edge chamfer", 100, 20, 130),
  lift: number(plan, "Nose lift", 0, -0.14, 0.14, 0.01, "m"),
  canopy: number(cockpit, "Canopy opening", 0, 0, 68, 1, "°"),
  cabinHeight: number(cockpit, "Cockpit rise", 100, 90, 112),
  ribs: number(cockpit, "Viewport spokes", 8, 6, 12, 1, ""),
  frame: number(cockpit, "Frame width", 100, 74, 128),
  opacity: number(cockpit, "Pane opacity", 65, 18, 100),
  upholstery: option("Seat, headrest and side consoles"),
  lights: option("Panel lights"),
  cover: option("Astromech socket cover"),
  portSocket: option("Socket on port wing"),
  gear: option("Landing supports"),
  stance: number(gear, "Contact stance", 100, 82, 114),
  upperFoils: number(gear, "Upper radiator opening", 0, 0, 100, 1, "°"),
  lowerFoils: number(gear, "Lower radiator opening", 0, 0, 100, 1, "°"),
  foilWidth: number(gear, "Radiator chord", 100, 80, 111),
  exhaust: number(gear, "Aft glow", 0, 0, 100),
  insignia: option("Roundels"),
  bands: number(paint, "Wing bars", 3, 0, 6, 1, ""),
  stripe: number(paint, "Paint coverage", 100, 60, 130),
  seams: option("Recessed panel lines"),
  bodyColor: tint("Airframe", 0xa5a39e),
  paintColor: tint("Primary enamel", 0xe0a813),
  foilColor: tint("Radiator inserts", 0xcda323),
  frameColor: tint("Windscreen rim", 0x777672),
  lensColor: tint("Canopy tint", 0x23303a),
  insertColor: tint("Socket accents", 0x274483),
  seatColor: tint("Seat cushions", 0x732d24),
  glowColor: tint("Exhaust tint", 0x97caff),
  wear: number(paint, "Surface wear", 71, 0, 100),
  polish: number(paint, "Lacquer gloss", 41, 0, 100),
};
export type Eta2Controls = { readonly [K in keyof typeof fields]: (typeof fields)[K]["value"] };
export type Eta2Parameters = Eta2Controls & { readonly design: typeof eta2Design };
const keys = Object.keys(fields) as (keyof Eta2Controls)[];
export const eta2Fields: readonly GalleryField[] = keys.map((key) => {
  const { value, ...field } = fields[key];
  void value;
  return { key, ...field };
});
export const eta2Anakin: Eta2Controls = Object.fromEntries(
  keys.map((k) => [k, fields[k].value]),
) as Eta2Controls;
export const eta2ObiWan: Eta2Controls = {
  ...eta2Anakin,
  paintColor: 0x8e2328,
  foilColor: 0x372f37,
  insertColor: 0x9f2929,
  bodyColor: 0xc4bfb8,
  lensColor: 0x1d232b,
  opacity: 74,
  stripe: 79,
  wear: 70,
};
/** @param key - Failing field. @returns Never. An invalid pose cannot silently become a closed one. */
function reject(key: string): never {
  throw new ContractFault("InvalidRequirement", "/eta2/" + key, "Invalid Eta-2 assignment");
}
/** @param input - Sparse director patch or complete stored recipe. @returns Bounded v1 parameters. */
export function decodeEta2Parameters(input: unknown): Eta2Parameters {
  if (!input || typeof input !== "object" || Array.isArray(input)) reject("");
  const raw = input as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(raw))
    if (k === "design" ? raw[k] !== eta2Design : !Object.hasOwn(fields, k)) reject(k);
  const out: Record<string, number | boolean> = {};
  for (const k of keys) {
    const s = fields[k],
      v = Object.hasOwn(raw, k) ? raw[k] : s.value;
    if (s.kind === "toggle") {
      if (typeof v !== "boolean") reject(k);
    } else if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < s.min ||
      v > s.max ||
      (("display" in s || k === "ribs" || k === "bands") && !Number.isInteger(v))
    )
      reject(k);
    out[k] = v;
  }
  return { ...(out as Eta2Controls), design: eta2Design };
}
