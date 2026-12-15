import type { Values } from "../contracts";

type Draw = (key: string) => number;
type Wall = "brick" | "concrete" | "plaster";

// Keep a palette appropriate to the substrate, not a set of independently
// random bright colours. The structure and normal-map stock remain native.
const silicate = [0xc8c3ac, 0xb7b1a3, 0xcec1a4, 0xb5afa3];
const firing = [0xac6d55, 0xb47d65, 0xb78a6e, 0xa47760];
const renewed = [0xd3c9b3, 0xdec9ac, 0xbfc9be, 0xcaad99, 0xbac4c8];
const panel = [0xb8b4a7, 0xbcb9bb, 0xb3b2a5, 0xc0b9aa, 0xacb2a9];
const guards = [0xb7b6a7, 0xa9aaa2, 0xc3b8a5, 0xb7bfc1];
const inserts = [0x8e9c9d, 0x989d8d, 0x9ba9ad, 0xafaea0, 0xad9887, 0x987563];
const sash = [0x96785e, 0xa49a87, 0xb0a38e, 0x876e59];
const pvc = [0xe3e2d7, 0xdbdcda, 0xe6decb, 0xd9d8d2];

const pick = (seq: readonly number[], t: number) => seq[Math.floor(t * seq.length)] ?? 0xb4b2a9;
const round = (x: number) => Math.round(100 * x) / 100;

function mix(a: number, b: number, t: number) {
  let rgb = 0;
  for (const shift of [0, 8, 16])
    rgb |= Math.round(((a >>> shift) & 255) * (1 - t) + ((b >>> shift) & 255) * t) << shift;
  return rgb;
}

/**
 * Related work orders select a common wall, joinery and metal palette;
 * tenant-by-tenant mixtures still belong to the native facade builder.
 * Set only editable construction pins, never a preset label, footprint,
 * entrance, storey count or per-view randomness.
 */
export function housingFinish(
  type: "walk-up" | "lift-slab",
  wall: Wall,
  means: number,
  sample: Draw,
): Values {
  const prime = sample("brick-family");
  const colours = wall === "brick" ? (prime < 0.52 ? silicate : firing) : wall === "plaster" ? renewed : panel;
  const face = pick(colours, sample("facing-lot"));
  const trim = pick(pvc, sample("pvc-order"));
  const guard = pick(guards, sample("sill-stock"));
  const insert = pick(inserts, sample("repair-stock"));
  const count = sample("sash-series");
  const glazed = round(0.36 + 0.53 * Math.sqrt(sample("glazing")));
  const renovated = wall === "plaster";
  const shared = {
    wallColour: face,
    endColour: mix(face, pick(colours, sample("end-lot")), 0.2 + 0.28 * sample("end-age")),
    balconyColour: guard,
    timberColour: pick(sash, sample("timber-order")),
    frameColour: trim,
    // Existing wall and roof stock consume the same bounded repair budget.
    repairs: round((renovated ? 0.025 : 0.09) + (renovated ? 0.08 : 0.21) * sample("repair-order")),
    replacement: round((renovated ? 0.55 : 0.30) + 0.29 * means + 0.13 * sample("casement")),
    glassColour: pick([0x74818a, 0x6d8188, 0x76858a, 0x7d8992], sample("panes")),
    // Nearly all resident upgrades stay close to the supplier palette.
    // Distinguish buildings by contiguous colours, not fluorescent bars.
    plinthColour: pick([0x625c55, 0x626365, 0x6f675e, 0x66695e], sample("foundation")),
  };
  if (type === "walk-up") {
    const baseWidth = count < 0.34 ? 1.32 : count < 0.83 ? 1.48 : 1.68;
    return {
      ...shared,
      openingWidth: baseWidth + 0.02 * Math.floor(sample("casement-span") * 4),
      openingHeight: round(1.28 + 0.22 * sample("casement-height")),
      endWidth: round(1.14 + 0.17 * sample("end-opening")),
      stairWidth: round(0.93 + 0.25 * sample("stair-opening")),
      stairHeight: round(1.54 + 0.39 * sample("stair-height")),
      triple: count < 0.83 ? 0.18 : 0.76,
      transoms: round(0.35 + 0.48 * sample("transom-order")),
      enclosure: glazed,
      lights: 3 + Math.floor(sample("insert-sashes") * 3),
      alternateColour: insert,
      retrofit: round(0.48 + 0.37 * sample("repair-count")),
      balconyWidth: round(0.71 + 0.155 * sample("balcony-slab")),
      metalColour: pick([0x919493, 0x979994, 0x7f8786, 0xa49f93], sample("roof-flashing")),
      bandColour: mix(face, trim, renovated ? 0.58 : 0.44),
      stairBand: renovated ? 0.76 : 0.42,
    };
  }
  const treatment = sample("belt-order");
  // Cast spandrels are structural on a fraction of the panel series.
  // Continuous pale mortar/concrete belts are rarer on an older brick tower.
  const belted = treatment < (wall === "brick" ? 0.34 : 0.68);
  return {
    ...shared,
    opening: (count < 0.31 ? 1.26 : count < 0.8 ? 1.46 : 1.64)
      + 0.02 * Math.floor(sample("casement-span") * 4),
    height: round(1.28 + 0.28 * sample("casement-height")),
    stairLight: round(1.02 + 0.43 * sample("stair-opening")),
    stairHeight: round(1.49 + 0.4 * sample("stair-height")),
    endLights: sample("end-stack") < 0.42 ? 0 : sample("end-stack") < 0.88 ? 1 : 2,
    endShift: round((sample("end-bias") - 0.5) * 1.3),
    triples: count < 0.8 ? 0.24 : 0.72,
    transoms: round(0.37 + 0.45 * sample("transom-order")),
    glazing: glazed,
    lights: 4 + Math.floor(sample("insert-sashes") * 3),
    ventilators: round(0.18 + 0.51 * sample("fanlight-order")),
    infillColour: insert,
    infillRate: round(0.32 + 0.46 * sample("repair-count")),
    coreColour: mix(face, treatment < 0.21 && renovated ? guard : trim, 0.2 + 0.38 * sample("stair-paint")),
    accentColour: mix(face, trim, treatment < 0.31 ? 0.76 : 0.48),
    colourBands: !belted ? 0 : treatment < 0.39 ? 1 : 2,
    bandHeight: round(0.08 + 0.09 * sample("spandrel-gauge")),
  };
}
