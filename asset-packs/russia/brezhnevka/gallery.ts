import {
  withGalleryFracture,
  type GalleryBuilder,
  type GalleryValues,
  type GalleryPreset,
} from "@scenurgy/asset-sdk";
import { decodeBrezhnevka, fields, type Brezhnevka } from "./parameters";

/** @param name - Card title. @param description - Inspection cues.
 * @param seed - Variation only. @param pins - Same editable primitives as the inspector.
 * @returns A complete recipe; neither addresses nor generation branch on captions. */
function example(
  name: string,
  description: string,
  seed: number,
  pins: Partial<Brezhnevka>,
): GalleryPreset {
  return { name, description, values: { interior: false, ...decodeBrezhnevka(pins), seed, lod: "near" } };
}
const presets = [
  example(
    "Panel · nine floors",
    "Stepped sections, exposed panel seams, pale cladding and enclosed stacks.",
    3051,
    {
      wallColour: 0xc9caca,
      endFinish: "concrete",
      endColour: 0xb0b1ad,
      colourBands: 0,
      coreColour: 0xbcb8ae,
      accentColour: 0xb5b9bc,
      shoulder: 0.88,
      attic: 1.03,
      liftRise: 1.29,
      glazing: 0.76,
      grilleRate: 0.55,
      balconyColour: 0xc4c3b7,
      replacement: 0.55,
      backShift: 0,
      backRate: 1,
    },
  ),
  example(
    "Blue tile · shopfront",
    "Blue tiled piers, white spandrels and an extended shopfront canopy.",
    8829,
    {
      floors: 14,
      sections: 1,
      bays: 4,
      finish: "ceramic",
      endFinish: "ceramic",
      endColour: 0xc3cbd1,
      wallColour: 0x7294a6,
      colourBands: 1,
      bandHeight: 0.45,
      accentColour: 0xf7f5ed,
      coreColour: 0x9bb7c8,
      annexDepth: 3.5,
      awning: 0.9,
      liftRise: 1.1,
      phase: 0,
      backShift: 0,
      stride: 3,
      shoulder: 0.72,
      inset: 0.33,
      glazing: 0.42,
      infillRate: 0.18,
      balconyColour: 0xe3e1d9,
      wear: 0.18,
      grime: 0.26,
      attic: 0.46,
    },
  ),
  example(
    "Russet end · paired stacks",
    "Rust-red end panels, paired loggias, exposed lift machinery and TV aerials.",
    5497,
    {
      endFinish: "concrete",
      endColour: 0x874537,
      endBelt: 0,
      jointColumns: 3,
      jointColour: 0xb2a798,
      colourBands: 0,
      phase: 1,
      stride: 4,
      run: 2,
      inset: 0.68,
      glazing: 0.71,
      attic: 0.09,
      stagger: 0,
      shoulder: 0,
      coreStep: 0,
      coreStripe: 0,
      masts: 1,
      balconyColour: 0xd4cec5,
      infillColour: 0xadb9b7,
      accentColour: 0xe1e1dd,
      wallColour: 0xdbcebb,
    },
  ),
  example(
    "Green guards · patched joints",
    "Slim end lights, heavy weathering, dark perimeter joints and open metal guards.",
    9171,
    {
      endFinish: "concrete",
      endColour: 0xccc2af,
      jointWidth: 0.084,
      jointColour: 0x807c78,
      endLights: 1,
      endShift: 0.86,
      endBelt: 0,
      phase: 2,
      backShift: 0,
      shoulder: 0.12,
      cheek: 0.07,
      balconyColour: 0x678774,
      infillColour: 0x656f60,
      accentColour: 0x608372,
      glazing: 0.74,
      infillRate: 0.32,
      colourBands: 0,
      grime: 0.79,
      wear: 0.88,
      age: 0.86,
      repairs: 0.27,
      coreStep: 0.13,
      attic: 1.22,
      liftRise: 0,
    },
  ),
  example(
    "Continuous loggias",
    "Broad joined balcony bands, a deep recess and independently altered glazing.",
    11489,
    {
      phase: 0,
      run: 2,
      backShift: 0,
      inset: 0.77,
      glazing: 0.74,
      balconyColour: 0xd9d8d5,
      accentColour: 0xb8b9b6,
      infillColour: 0xdfddd2,
      colourBands: 0,
      wallColour: 0xa6a49c,
      endFinish: "concrete",
      endColour: 0xb0afa6,
      stagger: 0,
      shoulder: 0,
      ribDepth: 0,
      coreStep: -0.12,
      coreStripe: 0,
      jointWidth: 0.025,
      grilleRate: 0.04,
      attic: 0.84,
      liftRise: 0.72,
    },
  ),
  example(
    "Sand brick · recessed balconies",
    "Warm sand-lime brick, stacked inset balconies, air conditioners and attic vents.",
    51021,
    {
      sections: 1,
      bays: 3,
      finish: "brick",
      endFinish: "brick",
      endColour: 0xd3b17e,
      wallColour: 0xd9bf97,
      coreColour: 0xc6a477,
      phase: 0,
      backShift: 0,
      run: 2,
      stride: 4,
      shoulder: 0,
      colourBands: 0,
      coreStep: -0.14,
      coreStripe: 0,
      inset: 0.88,
      glazing: 0.67,
      cheek: 0.92,
      ribDepth: 0.07,
      attic: 1.43,
      atticGrilles: 8,
      liftRise: 0.84,
      masts: 0.12,
      ventilation: 1,
      endLights: 2,
      jointColumns: 4,
      balconyColour: 0xb0a18b,
      infillColour: 0x835140,
      cooling: 0.29,
    },
  ),
  example(
    "Ribbed tower · pale concrete",
    "Stepped vertical blades, continuous horizontal screens and a teal entry.",
    3276,
    {
      sections: 1,
      floors: 15,
      bays: 2,
      bayWidth: 3.95,
      depth: 14.2,
      coreWidth: 2.85,
      coreStep: -0.86,
      stagger: 0,
      phase: 0,
      stride: 1,
      backShift: 0,
      backRate: 1,
      shoulder: 0.72,
      inset: 0.8,
      glazing: 0.95,
      ribDepth: 1.08,
      ribWidth: 0.39,
      cheek: 1,
      colourBands: 0,
      coreStripe: 0,
      endLights: 0,
      endFinish: "concrete",
      wallColour: 0xbcbab2,
      endColour: 0xb5b2a9,
      entryColour: 0x317476,
      coreColour: 0xaba79c,
      balconyColour: 0xc8c6c3,
      accentColour: 0x8d8175,
      infillColour: 0xb4b2a1,
      infillRate: 0.26,
      liftRise: 1.63,
      masts: 0,
      attic: 0.31,
      ventilation: 1,
    },
  ),
  example(
    "Re-roofed wing",
    "Low metal gable retrofitted to a brick midrise with renewed sashes.",
    1117,
    {
      sections: 2,
      floors: 6,
      bays: 2,
      roof: "gable",
      pitch: 16,
      finish: "brick",
      endFinish: "plaster",
      endColour: 0xd0c4ab,
      wallColour: 0xc78d68,
      roofColour: 0x6a797f,
      age: 0.36,
      grime: 0.22,
      repairs: 0.53,
      replacement: 0.93,
      coreStep: 0.28,
      stagger: 1.68,
      colourBands: 0,
      attic: 0.36,
      glazing: 0.38,
      grilleRate: 0.7,
      endLights: 1,
      liftRise: 0,
    },
  ),
];

/** @param values - Editable gallery assignment. @param damage - Extra data
 * only on demand in Flight. @param streetRelief - Use a compact local street facade.
 * @returns Renderer-ready batches for one LOD. */
async function build(values: GalleryValues, damage = false, streetRelief = false) {
  const { seed, lod, ...pins } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999
  )
    throw RangeError("Invalid Brezhnevka request");
  const p = decodeBrezhnevka(pins);
  const [{ surveyBrezhnevka }, { brezhnevkaPalette, brezhnevkaSubstances, pigment }, { project }] =
    await Promise.all([import("./survey"), import("./finishes"), import("../architecture")]);
  const { d } = surveyBrezhnevka(p, seed, level, true, undefined, streetRelief);
  const model = project(
    d,
    brezhnevkaSubstances(p),
    brezhnevkaPalette(p),
    p.storeyHeight,
    damage,
    "residential",
    {
      Provider: "russia:brezhnevka",
      Sections: p.sections,
      Storeys: p.floors,
      LOD: level,
      Roof: p.roof,
      Loggias: [...d.groups.values()].filter((g) => g.type === "Loggia").length,
      Windows: d.shapes.filter((s) => s.type === "WindowPane").length,
      "Length (m)": Number(
        ((p.coreWidth + 2 * p.bays * p.bayWidth) * p.sections + 0.632).toFixed(3),
      ),
    },
    pigment(d, p),
    // Each section's thick occupied centre is closed masonry, never glass
    // or a free-standing decorative liner. Keep the entrance recess outside.
    damage && !p.interior
      ? new Set(Array.from({ length: p.sections }, (_, i) => "section" + String(i + 1) + ".core"))
      : undefined,
    { ...p, localizedRepairs: p.roof === "flat" },
    p.interior,
  );
  return p.interior ? {...model,cameraLocations:(await import("./interior")).views(p)} : model;
}
/** @param values - Same admitted Brezhnevka controls as the normal stock.
 * @param seed - Exact native supplier seed. @returns Far envelope with
 * bounded three-dimensional street reveals. Not selected by World yet. */
export function buildBrezhnevkaStreet(values: GalleryValues, seed: number) {
  return build({ ...values, seed, lod: "far" }, false, true);
}

const card: GalleryBuilder = {
  id: "brezhnevka",
  name: "Brezhnevka · Брежневка",
  category: "Residential buildings",
  description:
    "Stepped lift blocks and apartment towers. Mix structural bay rhythms, recessed or projecting loggias, tenant glazing, end walls, service roofs, shopfronts and repairs. Optional stairs and apartments in every section.",
  tags: [
    "Russia",
    "Soviet",
    "Apartment building",
    "Loggia",
    "Секционный дом",
    "Девятиэтажка",
    "Панельный дом",
    "Брежневка",
    "Кирпичная башня",
  ],
  featured: true,
  heavy: true,
  previewImage: new URL("./slab.jpg", import.meta.url).href,
  fields: [
    {
      key: "lod",
      label: "Geometry detail",
      group: "Representation",
      kind: "select",
      options: [
        { value: "near", label: "Near" },
        { value: "mid", label: "Mid" },
        { value: "far", label: "Far" },
      ],
    },
    {
      key: "seed",
      label: "Variation seed",
      group: "Representation",
      kind: "range",
      min: 1,
      max: 99999,
      step: 1,
    },
    ...fields,
  ],
  presets,
  build,
};
const compatible: GalleryBuilder = {...card,previousSettings:[{
  fields:card.fields.filter(f=>f.key!=="interior"),additions:{interior:false},alsoDestructible:true
}]};
export default [withGalleryFracture(compatible, { buildEnabled: (values) => build(values, true) })];
