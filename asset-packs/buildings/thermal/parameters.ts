import { range, choice, toggle } from "../industrial/fields";
import { inspectFields, readPins, type Pins } from "../industrial/site-controls";
import { stackGroups } from "../industrial/chimneys/parameters";

/** The three service buildings occupy a shallow U around the +Z entrance;
 * a separate rack crosses behind the main hall. Towers and stacks use
 * independent centres and diameters, not scale copies of a prebuilt plant. */
const halls = {
  hallSpan: range("Powerhouse frontage", 54, 22, 84, 1, "m"),
  hallDepth: range("Powerhouse depth", 26, 20, 45, 1, "m"),
  floors: range("High window tiers", 3, 1, 4, 1),
  pitch: range("Storey pitch", 7.5, 5, 10, 0.5, "m"),
  roof: choice("Powerhouse roof", "monitor", "sawtooth", "flat", "gable", "barrel"),
  wings: range("Side halls", 2, 0, 2, 1),
  firstWing: choice("First workshop", "east", "west"),
  lane: range("Gate and lane width", 8, 6, 14, 0.5, "m"),
  fence: toggle("Perimeter panels", true),
  gateOpen: toggle("Gate starts open", false),
  services: range("Equipment bay coverage", 0.84),
  receiving: range("Covered deliveries and storage", 0),
  pipework: range("Ground pipework", 0.86),
  racks: range("Overhead runs", 3, 0, 5, 1),
};
const skyline = {
  stacks: range("Stack count", 3, 1, 5, 1),
  variation: range("Height variation", 0.26),
  towers: range("Cooling towers", 4, 0, 8, 1),
  doubleRow: toggle("Offset second bank", false),
  diameter: range("Tower base diameter", 27, 13, 46, 1, "m"),
  height: range("Tower shell height", 47, 18, 86, 1, "m"),
  waist: range("Narrowest diameter ratio", 0.56, 0.45, 0.85, 0.01),
  neck: range("Neck height ratio", 0.71, 0.54, 0.8, 0.01),
  flare: range("Upper flare", 0.35),
  steam: range("Cooling vapour", 0.58),
};
const controls = {
  ...halls,
  ...skyline,
  ...stackGroups.Chimney,
  ...stackGroups.Plume,
  ...stackGroups["Service buildings"],
};
export type Thermal = Pins<typeof controls>;
export const thermalFields = inspectFields({ Layout: halls, Skyline: skyline, ...stackGroups });
/** @param input - Sparse pins. @returns Validated scalar site design. */
export const decodeThermal = (input: unknown): Thermal => readPins(controls, input);
export { thermalPlan, type ThermalChild } from "./plan";

/** @param seed - Unsigned feature key. @param region - Current placement culture.
 * @param cost - Neighbourhood investment, 0–1. @returns Editable, inspector-
 * snapped pins. Region is a soft prior for stock and architectural details,
 * not a switch in the geometry code. Independent streams avoid rerolling
 * siblings when a new styling decision is added. */
export function thermalPins(seed: number, region: "american" | "russia", cost: number): Thermal {
  if (!Number.isFinite(cost) || cost < 0 || cost > 1 || !["american", "russia"].includes(region))
    throw new RangeError("Unknown thermal site context");
  const sample = (index: number) => {
    let h = Math.imul(seed ^ (index * 0x9e3779b9), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 16), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 0x100000000;
  };
  const pct = (v: number) => Math.round(100 * v) / 100;
  const east = region === "russia",
    large = sample(1) > 0.44;
  return decodeThermal({
    seed,
    soviet: pct((east ? 0.54 : 0.02) + 0.39 * sample(2)),
    modern: pct(0.09 + cost * 0.57 + 0.22 * sample(3)),
    victorian: pct((east ? 0.23 : 0.65) * (1 - cost) * sample(4)),
    cladding:
      sample(5) < 0.4 * (1 - cost) ? "brick" : east && sample(6) > 0.22 ? "concrete" : "metal",
    abandonment: pct(0.05 + 0.36 * (1 - cost) + 0.21 * sample(7)),
    wings: large ? 2 : 1,
    firstWing: sample(8) > 0.5 ? "east" : "west",
    floors: large ? 3 : 2,
    roof: sample(9) < 0.38 ? "flat" : sample(10) < 0.55 ? "monitor" : "sawtooth",
    hallSpan: (large ? 46 : 24) + Math.floor(15 * sample(11)),
    hallDepth: 20 + Math.floor(10 * sample(12)),
    stacks: 1 + Math.floor((large ? 3 : 2) * sample(13)),
    stackPattern:
      sample(14) < (east ? 0.8 : 0.35) ? "striped" : sample(15) < 0.5 ? "brick" : "concrete",
    stackHeight: (large ? 84 : 40) + Math.floor(28 * sample(16)),
    stackBands: 3 + Math.floor(3 * sample(17)),
    stackRadius: large ? 4 : 2.8,
    diameter: (large ? 22 : 16) + Math.floor(7 * sample(18)),
    height: large ? 48 : 29,
    towers: large ? 2 + Math.floor(4 * sample(19)) : Math.floor(3 * sample(20)),
    doubleRow: large && sample(21) > 0.68,
    smoke: pct(0.35 + sample(22) * 0.59),
    steam: pct(0.38 + sample(23) * 0.58),
    services: pct(0.23 + 0.32 * cost + 0.38 * sample(25)),
    receiving: pct(0.35 + cost * 0.23 + sample(27) * 0.38),
    pipework: pct(0.45 + 0.5 * sample(26)),
    variation: pct(0.45 * sample(24)),
  });
}
