import {
  withGalleryFracture,
  type GalleryBuilder,
  type GalleryPreset,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { decodeBlock, fields, type Block } from "./parameters";

/** Complete settings are serializable, editable examples. No builder checks
 * the preset index, name, seed or specific colour value. */
function example(
  name: string,
  description: string,
  seed: number,
  pins: Partial<Block>,
): GalleryPreset {
  return { name, description, values: { entranceSide:"front",groundShop:"none",interior:false,...decodeBlock(pins), seed, lod: "near" } };
}
const presets = [
  example(
    "Concrete · five floors",
    "Weathered pale concrete, split sashes and independently enclosed balconies.",
    5318,
    { frontRate: 0.92, offset: 0 },
  ),
  example(
    "Silicate brick · pitched roof",
    "Warm sand-lime brick, low folded sheet gable and exposed chimneys.",
    348,
    {
      finish: "brick",
      endFinish: "brick",
      seam: 0,
      endSeam: 0,
      stairBand: 0.02,
      beltHeight: 0,
      wallColour: 0xcfbb99,
      endColour: 0xc7aa80,
      roof: "gable",
      roofing: "metal",
      roofColour: 0x939a9b,
      sections: 2,
      frontRate: 0.92,
      offset: 0,
      endWindows: 2,
      gasPipe: 1,
      mottling: 0.33,
      wear: 0.22,
      age: 0.57,
      ribPitch: 0.21,
    },
  ),
  example(
    "Ochre panel · green guards",
    "Warm painted panels, blind exposed aggregate ends and green balcony skins.",
    235,
    {
      finish: "plaster",
      wallColour: 0xdfbf74,
      endWindows: 0,
      endColour: 0x99948a,
      frontRate: 1,
      solidGuard: 0.96,
      enclosure: 0.25,
      retrofit: 0.18,
      balconyColour: 0x5d896f,
      replacement: 0.44,
      guardHeight: 0.16,
    },
  ),
  example(
    "Three-storey walk-up",
    "A long course of russet brick, few balconies, silver roof and repaired patches.",
    571,
    {
      floors: 3,
      sections: 4,
      finish: "brick",
      endFinish: "brick",
      wallColour: 0xbb895e,
      endColour: 0xb28262,
      roof: "gable",
      roofing: "metal",
      roofColour: 0x939d9c,
      vents: 3,
      frontRate: 0.32,
      enclosure: 0.24,
      seam: 0,
      endSeam: 0,
      beltHeight: 0,
      repairs: 0.38,
      mottling: 0.2,
    },
  ),
  example(
    "Peeling grey · timber repairs",
    "Old stacked enclosures with timber, varied painted sheet and replacement glazing.",
    9082,
    {
      sections: 3,
      age: 0.94,
      grime: 0.93,
      wear: 0.88,
      mottling: 0.89,
      rust: 0.88,
      frontRate: 0.95,
      enclosure: 0.7,
      retrofit: 0.93,
      wallColour: 0xa7a7a3,
      endWindows: 2,
      replacement: 0.28,
    },
  ),
  example(
    "Refaced lemon plaster",
    "Pale renovated stair strips and new joinery, flat roof, dark metal doors.",
    557,
    {
      sections: 2,
      bays: 3,
      finish: "plaster",
      endFinish: "plaster",
      endWindows: 0,
      wallColour: 0xf4d078,
      endColour: 0xeac574,
      seam: 0,
      endSeam: 0,
      age: 0.12,
      wear: 0.09,
      grime: 0.15,
      rust: 0.04,
      repairs: 0,
      stairBand: 0.92,
      mottling: 0.06,
      replacement: 0.89,
      frontRate: 0.28,
      canopySlope: 7,
      glassHaze: 0.05,
    },
  ),
  example(
    "Bare rails · cream brick",
    "Narrow open rail balconies, visible downpipes and no enclosure glass.",
    627,
    {
      sections: 3,
      finish: "brick",
      endFinish: "brick",
      frontRate: 1,
      solidGuard: 0,
      enclosure: 0,
      age: 0.44,
      wallColour: 0xd7c6a5,
      endColour: 0xc6b599,
      seam: 0,
      endSeam: 0,
      beltHeight: 0,
      gasPipe: 1,
      pipes: 2,
    },
  ),
  example(
    "Roofscape · five floors",
    "Corrugated sheet, attic slats and aerials on an older panel block.",
    320,
    {
      roof: "gable",
      roofing: "metal",
      pitch: 18,
      vents: 4,
      aerials: 1,
      ribPitch: 0.16,
      roofColour: 0x97a0a4,
      guardHeight: 0.56,
      endWindows: 0,
      atticVents: 3,
    },
  ),
];

/** Build only the requested representation; material quality belongs to the
 * common Models renderer, not another builder-specific 2K selector. */
async function build(
  values: GalleryValues,
  damage = false,
  streetRelief = false,
  pedestrianPrivacy = false,
  lowerGuards = false,
) {
  const { seed, lod, ...pins } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999
  )
    throw Error("Invalid housing preview");
  const p = decodeBlock(pins);
  const [{ survey }, { palette, pigment, substances }, { project, paint }] = await Promise.all([
    import("./survey"),
    import("./finishes"),
    import("../architecture"),
  ]);
  const { d } = survey(p, seed, level, true, undefined, streetRelief, pedestrianPrivacy);
  if (lowerGuards) (await import("./low-guards")).addLowOpenGuards(d, p);
  const projection = project(
    d,
    substances(p),
    palette(p),
    p.storeyHeight,
    damage,
    "residential",
    {
      Provider: "russia:khrushchyovka",
      Storeys: p.floors,
      Sections: p.sections,
      LOD: level,
      Windows: d.shapes.filter((s) => s.type === "WindowPane").length,
      Balconies: [...d.groups.values()].filter((g) => g.type === "Balcony").length,
      Roof: p.roof,
      "Length (m)": Number(((2 * p.bays * p.bayWidth + p.coreWidth) * p.sections).toFixed(2)),
    },
    pigment(d, p),
    damage && !p.interior ? new Set(["occupied"]) : undefined,
    { ...p, localizedRepairs: p.roof === "flat" },
    p.interior,
  );
  const model=p.interior?{...projection,cameraLocations:(await import("./interior")).walkUpViews(p)}:projection;
  // Only installed lenses are controllable. Do not brighten the trim sharing
  // their source batch, adjacent entrances, or the canopy material. Damage
  // removes live ownership of fractured lamp fragments in this inspection mode.
  if (damage) return model;
  const emissionControls = d.shapes
    .filter((s) => s.type === "PorchLamp")
    .map(({ id, finish }, i) => ({
      kind: "emission" as const,
      path: [id],
      id: "power",
      label: "Entrance lamp " + String(i + 1),
      initial: 0,
      durationTicks: 12,
      coldReflectance: 0.14,
      parts: [id],
      ratings: [{ material: paint(finish), emission: 3, rgb: 0xffe4b8 }],
    }));
  return emissionControls.length ? { ...model, emissionControls } : model;
}
/** Same Far construction envelope with a bounded street aperture section.
 * Called only by the regional world projection, not by gallery controls
 * or signed assets. Material quality never controls this geometry. */
export function buildWalkUpStreet(pins: GalleryValues, seed: number) {
  return buildWalkUpWorld(pins, seed, true, false);
}

/** One native shell for the vector provider. The privacy programme never changes
 * its relief, mesh layout or finish. Models and exact pins keep their own treatment.
 * @param local - Existing Near/Mid front relief rather than the ordinary Far sheet.
 * @param pedestrianPrivacy - The planner admitted a primary private residential frontage. */
export function buildWalkUpWorld(pins: GalleryValues, seed: number, local: boolean, pedestrianPrivacy: boolean) {
  return build({ ...pins, seed, lod: "far" }, false, local, pedestrianPrivacy);
}

/** Compact source candidate for the native consumer, not an installed
 * World or Models default. Reuse the already admitted private street/near
 * input; the caller must still check a finished effective packet against its
 * real shared-backing budget before using these optional decorative guards. */
export function buildWalkUpLowGuards(pins: GalleryValues, seed: number) {
  return build({ ...pins, seed, lod: "far" }, false, true, true, true);
}

/** Build only the optional rail batch for the World packet. Survey the same
 * deterministic native stock for supports, but never project its original
 * geometry again: stock views are already admitted and may alias the page.
 * The scratch draft intentionally carries no door controls or room owners. */
export async function buildWalkUpGuardOverlay(pins: GalleryValues, seed: number) {
  const p = decodeBlock(pins);
  const [{ survey }, { Draft }, { addLowOpenGuards }, { project }, { substances, palette }] =
    await Promise.all([
      import("./survey"),
      import("@scenurgy/buildings-pack/houses/draft"),
      import("./low-guards"),
      import("../architecture"),
      import("./finishes"),
    ]);
  const { d } = survey(p, seed, 2, true, undefined, true, true);
  const first = d.shapes.length;
  addLowOpenGuards(d, p);
  if (d.shapes.length === first) return [];
  const overlay = new Draft(2, seed);
  overlay.shapes.push(...d.shapes.slice(first));
  return project(overlay, substances(p), palette(p), p.storeyHeight, false, "residential", {}).meshes
    .map((draw) => ({ ...draw, part: "street-guard" }));
}

const card: GalleryBuilder = {
  id: "khrushchyovka",
  name: "Khrushchyovka · Хрущёвка",
  category: "Residential buildings",
  description:
    "From precast panel blocks to pitched brick walk-ups. Compose stair sections, joinery, tenant retrofits, roof services, palette and wear. Optional stairs and unfurnished apartments on every storey.",
  tags: [
    "Khrushchevka",
    "Khrushchovka",
    "Хрущевка",
    "Панелька",
    "Пятиэтажка",
    "Кирпичный дом",
    "Russia",
    "Soviet",
    "Housing",
    "Apartments",
  ],
  featured: true,
  heavy: true,
  previewImage: new URL("./panel.jpg", import.meta.url).href,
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
