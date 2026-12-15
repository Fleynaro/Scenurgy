import { inspectFields, readPins, type Pins } from "../industrial/site-controls";
import { choice, colour, range, toggle } from "../industrial/fields";

const site = {
  seed: range("Variation seed", 517, 0, 0xffffffff, 1),
  width: range("Lease width", 174, 100, 320, 0.5, "m"),
  depth: range("Lease depth", 142, 100, 280, 0.5, "m"),
  lane: range("Service lane", 7, 5, 10, 0.25, "m"),
  storageSide: choice("Storage side", "east", "west"),
  hallShare: range("Share for frontage halls", 0.29, 0.18, 0.39),
  fence: choice("Perimeter", "palisade", "concrete", "none"),
  fenceHeight: range("Boundary height", 2.15, 1, 3.4, 0.05, "m"),
  markings: toggle("Service markings", true),
};
const process = {
  processRows: range("Process rows", 2, 1, 3, 1),
  columns: range("Column groups per row", 3, 1, 4, 1),
  columnHeight: range("Maximum tower height", 48, 17, 88, 0.5, "m"),
  columnRadius: range("Preferred tower radius", 2.2, 1, 4.2, 0.1, "m"),
  profile: choice("Column silhouette", "stepped", "straight", "taper"),
  skyline: range("Height variation", 0.57),
  companions: range("Companion drums", 0.72),
  platforms: range("Gallery levels", 4, 1, 6, 1),
  hoodVariation: range("Hood and deck variety", 0.78),
  framing: range("Frame height", 0.62),
  ladders: toggle("Service ladders", true),
  rackHeight: range("Pipe bridge height", 7, 4, 11, 0.25, "m"),
  rackWidth: range("Preferred bridge width", 3.6, 2, 6, 0.1, "m"),
  pipeCount: range("Lines on bridge", 5, 2, 7, 1),
  secondaryLines: range("Lower rack lines", 3, 0, 4, 1),
  surfaceLines: range("Ground-level lines per rack", 3, 0, 5, 1),
  surfaceGauge: range("Ground-line gauge", 0.92, 0.55, 1.25),
  braces: toggle("Diagonal frame bracing", true),
};
const storage = {
  yardRacks: range("Racks along tank yard", 1, 0, 2, 1),
  tankRows: range("Tank rows", 3, 1, 4, 1),
  tankColumns: range("Tanks per row", 2, 1, 4, 1),
  tankRadius: range("Preferred tank radius", 14, 3, 24, 0.25, "m"),
  tankHeight: range("Tank wall height", 10, 3, 19, 0.25, "m"),
  tankRoof: choice("Tank roof", "shallow", "cone", "flat"),
  rowStagger: range("Alternating row offset", 0.45, 0, 0.55),
  walkways: toggle("Tank roof walkways", true),
  band: range("Painted belt width", 0.13, 0, 0.36),
  curbs: toggle("Enclosed tank yard", true),
};
const halls = {
  interior: toggle("Hall interiors (Near)", false),
  hallWidth: range("Hall frontage coverage", 0.84, 0.5, 1),
  hallHeight: range("Warehouse height", 8, 5, 12, 0.1, "m"),
  roof: choice("Warehouse roof", "monitor", "shed", "flat", "gable", "sawtooth"),
  gates: range("Loading gates per hall", 3, 1, 5, 1),
  glazing: range("Hall glazing", 0.34),
  cladding: choice("Hall stock", "metal", "concrete", "brick"),
};
const finishes = {
  wear: range("Weathering", 0.22),
  lighting: range("Service lights", 0.68),
  metalness: range("Exposed metal", 0.56),
  wallColour: colour("Hall cladding", 0x91a5ac),
  metalColour: colour("Towers and lines", 0xadb8bf),
  trimColour: colour("Tank paint", 0xe6e1d6),
  accentColour: colour("Bands and handrails", 0xb84126),
  panelColour: colour("Structural steel", 0x3b515b),
  roofColour: colour("Roofing", 0x657582),
};
const schema = { ...site, ...process, ...storage, ...halls, ...finishes };
export type Refinery = Pins<typeof schema>;

/** @param source - Sparse regional request or a saved complete recipe. No implicit
 * string conversion: an explicit zero on lighting or trim must survive.
 * @returns Scalar data only. Site planning must not import any geometry code. */
export function decodeRefinery(source: unknown): Refinery {
  return readPins(schema, source);
}

/** @param seed - Admitted local variation key.
 * @param region - Built fabric convention, never an eligibility condition.
 * @param cost - Local economic context, not a proxy for site area.
 * @returns Suggested, overridable controls. A caller must first reserve dry
 * industrial land and then pin actual lease extents over these recommendations. */
export function refineryPins(seed: number, region: "american" | "russia", cost: number): Refinery {
  if (!Number.isFinite(cost) || cost < 0 || cost > 1 || !["american", "russia"].includes(region))
    throw new RangeError("Invalid refinery context");
  const pick = (channel: number) => {
    let n = Math.imul(seed ^ Math.imul(channel, 0x9e3779b9), 0x7feb352d);
    n = Math.imul(n ^ (n >>> 16), 0x846ca68b);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const east = region === "russia";
  return decodeRefinery({
    seed,
    width: 125 + Math.floor(119 * pick(12)),
    depth: 112 + Math.floor(104 * pick(13)),
    hallShare: (23 + Math.floor(12 * pick(14))) / 100,
    rowStagger: pick(21) < 0.25 ? 0 : (17 + Math.floor(38 * pick(22))) / 100,
    secondaryLines: 1 + Math.floor(4 * pick(23)),
    surfaceLines: 2 + Math.floor(4 * pick(25)),
    surfaceGauge: (67 + Math.floor(49 * pick(26))) / 100,
    hoodVariation: (38 + Math.floor(63 * pick(24))) / 100,
    yardRacks: Math.floor(3 * pick(20)),
    tankRadius: 10 + Math.floor(10 * pick(15)),
    columnRadius: (16 + Math.floor(12 * pick(16))) / 10,
    tankRoof: pick(17) < 0.44 ? "shallow" : pick(17) < 0.8 ? "flat" : "cone",
    rackWidth: (29 + Math.floor(17 * pick(18))) / 10,
    pipeCount: 3 + Math.floor(5 * pick(19)),
    storageSide: pick(1) < 0.5 ? "west" : "east",
    tankColumns: 2 + Math.floor(pick(2) * 2),
    tankRows: 2 + Math.floor(pick(3) * 3),
    processRows: pick(4) < 0.5 ? 2 : 3,
    columns: 2 + Math.floor(pick(5) * 3),
    profile: pick(6) < 0.4 ? "straight" : pick(6) < 0.7 ? "taper" : "stepped",
    columnHeight: 31 + Math.floor(pick(7) * 36),
    cladding: east && cost < 0.64 ? (pick(8) < 0.65 ? "concrete" : "brick") : "metal",
    fence: east && cost < 0.58 ? "concrete" : "palisade",
    roof: east ? "sawtooth" : pick(9) < 0.5 ? "monitor" : "shed",
    wear: Math.round(48 * (1 - cost) + 18 * pick(10)) / 100,
    accentColour: east
      ? pick(11) < 0.5
        ? 0xb82721
        : 0x325d95
      : pick(11) < 0.5
        ? 0xde9732
        : 0x8f3824,
    wallColour: east ? 0xbab4a1 : 0xaabec5,
    panelColour: east ? 0x485660 : 0x394b50,
  });
}

export const refineryFields = inspectFields({
  Representation: { cutaway: range("Lift hall roofs (Near with interiors)", 0, 0, 1, 1) },
  Estate: site,
  "Column courts": process,
  Storage: storage,
  Halls: halls,
  Finishes: finishes,
});

export { refineryPlan, type RefineryChild } from "./plan";
