import { previousExterior } from "../interiors/controls";
import {
  withGalleryFracture,
  galleryEmitterBanks,
  type GalleryBuilder,
  type GalleryValues,
  type GalleryPreset,
  type GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import { decodeShoppingCentre, fields, type ShoppingCentre as P } from "./parameters";

/** All examples are editable values. The survey never receives the caption. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<P>,
): GalleryPreset {
  return {
    name,
    description,
    values: { interior: false, ...decodeShoppingCentre(values), seed, lod: "near" },
  };
}

const presets = [
  preset(
    "City arcade · Городской ТЦ",
    "Three floors, bowed glass gallery, paired tenant stacks and a deep entry.",
    3211,
    { neglect: 0 },
  ),
  preset(
    "Neighbourhood · Районный",
    "Short two-storey blue and white cassette arcade with a projecting red shop marquee.",
    1337,
    {
      leftBays: 2,
      rightBays: 2,
      span: 10,
      levels: 2,
      bay: 4.5,
      depth: 14,
      projection: 0.3,
      bow: 0,
      neck: 1,
      cantilever: 0,
      drumCrown: 0.6,
      wallTint: 0xd4d7da,
      pierTint: 0x195298,
      stripeTint: 0xc23b34,
      crownTint: 0x154b80,
      wingGlass: 0.86,
      glassTint: 0x4589bc,
      blindFloors: 0,
      stacks: 0,
      shopSigns: 1,
      marquee: 1.3,
      title: "ТЦ",
      ribbon: 0.5,
      canopy: 2.35,
      docks: 1,
    },
  ),
  preset(
    "Rotunda · Стеклянный зал",
    "A pavilion built around one tall curved room, without any flanking retail volumes.",
    8551,
    {
      span: 27,
      leftBays: 0,
      rightBays: 0,
      depth: 18,
      levels: 2,
      base: 5.25,
      storey: 6,
      neck: 0.16,
      facets: 11,
      bow: 10.8,
      rounding: 1,
      drumGlass: 1,
      drumCrown: 2,
      glassTint: 0x5a7881,
      frameTint: 0xa69979,
      crownTint: 0xbab4a2,
      ribbon: 0,
      canopy: 0,
      marquee: 1.55,
      title: "КОСМОС",
      signSpan: 1,
      drumRibs: 0.06,
      transoms: 1,
      podium: 1.3,
    },
  ),
  preset(
    "Tower and media wall · Башня",
    "Smoked glass curtain, single raised directory and a large tenant panel.",
    6449,
    {
      leftBays: 5,
      rightBays: 1,
      span: 13,
      projection: 0.1,
      neck: 1,
      bow: 0,
      bay: 7.5,
      depth: 32,
      levels: 4,
      towerRise: 7,
      towerDepth: 7,
      stacks: 0,
      directory: 5,
      marquee: 0,
      billboard: 0.64,
      neglect: 0,
      glassTint: 0x293b50,
      wingGlass: 0.93,
      returnGlass: 0.83,
      blindFloors: 0,
      wallTint: 0x354553,
      pierTint: 0x354553,
      stripeTint: 0x7b2631,
      crownTint: 0x495968,
      frameTint: 0x394451,
      cantilever: 0,
      bladeInterval: 0,
      shopSigns: 0.33,
      ribbon: 0.1,
      pier: 0.21,
      canopy: 0.6,
      canopyFall: 0.24,
      transoms: 3,
    },
  ),
  preset(
    "Upper box · Консоль",
    "A nearly blind graphite cap cantilevered over two long floors of shops.",
    6784,
    {
      leftBays: 3,
      rightBays: 4,
      span: 12,
      bay: 7,
      levels: 5,
      base: 4.5,
      depth: 45,
      storey: 3.85,
      wingGlass: 0.96,
      blindFloors: 2,
      returnGlass: 0.83,
      stacks: 0,
      cantilever: 2.4,
      drumGlass: 0.73,
      wallTint: 0x615f5c,
      pierTint: 0x77716c,
      ribbon: 0,
      projection: 1,
      bow: 1.8,
      canopy: 0,
      marquee: 2,
      title: "ЦЕНТР",
      bladeInterval: 0,
      frameTint: 0x7e8286,
    },
  ),
  preset(
    "Gabled trading hall · Пассаж",
    "Folded ridge, tall white entrance ribs, slim blue trim and high service windows.",
    7312,
    {
      leftBays: 2,
      rightBays: 2,
      levels: 3,
      depth: 52,
      span: 18,
      projection: 0,
      neck: 1,
      bow: 0,
      gable: 4.2,
      marquee: 0,
      ribbon: 0.4,
      cantilever: 0.15,
      drumGlass: 0.53,
      drumRibs: 0.39,
      frameTint: 0xeeeae4,
      wallTint: 0xaaaaa2,
      pierTint: 0xdeddd5,
      stripeTint: 0x1f5188,
      crownTint: 0x18539a,
      wingGlass: 0.18,
      streetGlass: 0.48,
      stacks: 1,
      directory: 2,
      canopy: 2.45,
      facing: "plaster",
      returnGlass: 0.17,
    },
  ),
  preset(
    "Regional market · Ярмарка",
    "Long-span exhibition hall with six banks of entry doors, rooflights and a loading yard.",
    327,
    {
      leftBays: 5,
      rightBays: 5,
      span: 64,
      depth: 97,
      levels: 2,
      bay: 9,
      storey: 6,
      base: 5.7,
      neck: 0.86,
      entrances: 6,
      bow: 2.4,
      facets: 3,
      projection: 0,
      blindFloors: 1,
      stacks: 0,
      directory: 0,
      wallTint: 0xa35247,
      pierTint: 0xddd4bc,
      crownTint: 0xf2f0ec,
      drumCrown: 1.25,
      marquee: 4.3,
      title: "ПЛАНЕТА",
      signSpan: 0.82,
      canopy: 4.6,
      shopSigns: 0,
      plant: 5,
      skylight: 9,
      docks: 6,
      dockDepth: 3.2,
      bladeInterval: 0,
    },
  ),
  preset(
    "Vacant wing · Заброшенное крыло",
    "Mixed repairs, corroded metal, empty notices, split cladding and boarded lights.",
    9721,
    {
      levels: 4,
      span: 14,
      westRecess: 3,
      eastRecess: 7,
      leftStep: -2,
      rightStep: 1,
      leftBays: 3,
      rightBays: 2,
      streetGlass: 0.71,
      wingGlass: 0.52,
      age: 0.95,
      oxide: 0.86,
      grime: 0.74,
      haze: 0.72,
      breakage: 0.58,
      cracks: 0.75,
      neglect: 0.63,
      boards: 0.61,
      wallTint: 0x9faaa1,
      patch: 0.85,
      canopy: 2.85,
      facing: "concrete",
      bow: 1.3,
      towerRise: 1.4,
    },
  ),
];

/** Build once per requested quality. The physical and optical projections
 * share this exact stock. Keep collision-only occupation out of the lobby. */
async function render(values: GalleryValues, damage: boolean, quality: GalleryGeometryQuality) {
  const { seed, lod, ...pins } = values;
  const level = ["near", "mid", "far"].indexOf(String(lod));
  if (
    level < 0 ||
    typeof seed !== "number" ||
    !Number.isSafeInteger(seed) ||
    seed < 1 ||
    seed > 99999
  )
    throw RangeError("Invalid retail projection");
  const p = decodeShoppingCentre(pins);
  const [
    { surveyShoppingCentre },
    { shoppingCentreSubstances, shoppingCentrePalette, shoppingPigment },
    { project, paint },
  ] = await Promise.all([import("./survey"), import("./finishes"), import("../architecture")]);
  const { d, area } = surveyShoppingCentre(p, seed, level, true, undefined, quality);
  // The central occupied core, wing masses and thick overhangs never include
  // the modeled public porch. Avoid allocating any damage-only records on dry builds.
  const solid = damage
    ? new Set(
        d.shapes.filter((s) => s.type === "ExteriorWall" && s.finish === "wall").map((s) => s.id),
      )
    : undefined;
  const projection = project(
    d,
    shoppingCentreSubstances(p),
    shoppingCentrePalette(p),
    p.storey,
    damage,
    "retail",
    {
      Provider: "russia:shoppingCentre",
      LOD: level,
      Geometry: quality,
      Storeys: p.levels,
      "Floor area (m²)": Math.round(area),
      "Frontage (m)": p.span + (p.leftBays + p.rightBays) * p.bay,
      "Entry pairs": [...d.groups.values()].filter((g) => g.type === "Entrance").length,
      "Tenant panels": d.shapes.filter((s) => s.type === "SignCase").length,
    },
    shoppingPigment(d, p),
    solid,
    undefined,
    p.interior,
  );
  const model = p.interior
    ? { ...projection, cameraLocations: (await import("./interior")).views(p) }
    : projection;
  const emissionControls = (["light", "floor"] as const).flatMap((role) =>
    galleryEmitterBanks({
      path: ["lighting", role],
      label: role === "light" ? "Tenant lettering" : "Canopy lighting",
      material: paint(role),
      parts: d.shapes.filter((s) => s.finish === role).map((s) => s.id),
      emission: role === "light" ? p.letterPower : p.lights,
      standbyEmission: 1,
    }),
  );
  return emissionControls.length ? { ...model, emissionControls } : model;
}

function at(quality: GalleryGeometryQuality) {
  const card: GalleryBuilder = {
    id: "shopping-centre",
    name: "Shopping centre · Торговый центр",
    category: "Commercial buildings",
    description:
      "Configure a neighbourhood retail arcade, mall or market. Articulate the wings, bend the entrance curtain, stack tenant signs, open the sliding portals and inspect the delivery yard. Optional galleries, display bays and stairs.",
    tags: [
      "Russia",
      "Retail",
      "Mall",
      "ТРЦ",
      "ТЦ",
      "Торговый центр",
      "Магазин",
      "Пассаж",
      "Ярмарка",
    ],
    featured: true,
    heavy: true,
    previewImage: new URL("./arcade.jpg", import.meta.url).href,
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
    build: (values) => render(values, false, quality),
  };
  return withGalleryFracture(previousExterior(card), {
    buildEnabled: (values) => render(values, true, quality),
  });
}
const base = at("standard");
export default [
  {
    ...base,
    geometryQuality: true,
    buildGeometry(values, { geometryQuality }) {
      return (geometryQuality === "standard" ? base : at(geometryQuality)).build(values);
    },
  } satisfies GalleryBuilder,
];
