import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryMesh,
  type GalleryModel,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { levels } from "../../shared/carrier-gallery";
import { loadSections, type Level } from "./kit";
import { faceMap } from "./optics";
import { palette, standard } from "./paint";

const defaults = {
  ...standard,
  breadth: 100,
  depth: 100,
  wear: Math.round(100 * standard.wear),
  power: Math.round(100 * standard.power),
  lod: "near",
};
const fields: GalleryField[] = [
  {
    key: "length",
    label: "Hull length",
    group: "Dimensions",
    kind: "range",
    min: 220,
    max: 420,
    step: 1,
    unit: "m",
  },
  {
    key: "breadth",
    label: "Beam",
    group: "Dimensions",
    kind: "range",
    min: 80,
    max: 120,
    step: 1,
    unit: "%",
  },
  {
    key: "depth",
    label: "Vertical profile",
    group: "Dimensions",
    kind: "range",
    min: 85,
    max: 115,
    step: 1,
    unit: "%",
  },
  {
    key: "hull",
    label: "Hull enamel",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
  },
  {
    key: "accent",
    label: "Plate markings",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
  },
  {
    key: "wear",
    label: "Weathering",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
  {
    key: "power",
    label: "Aft glow",
    group: "Lights",
    kind: "range",
    min: 0,
    max: 100,
    step: 1,
    unit: "%",
  },
  {
    key: "lod",
    label: "Geometry detail",
    group: "Representation",
    kind: "select",
    options: levels,
  },
];

/**
 * Apply one transform to every owner, including glass and side frames.
 * The inverse transpose of a positive axis scale is the reciprocal scale.
 * Do not renormalise the identity case: those are original source normals.
 * @param positions - Private transfer-ready section coordinates.
 * @param normals - Per-corner authored hard and soft normals.
 * @param recipe - Whole-ship scale and two independent hull proportions.
 */
function resize(positions: Float32Array, normals: Float32Array, recipe: typeof defaults) {
  const ratio = recipe.length / standard.length,
    beam = recipe.breadth / 100,
    height = recipe.depth / 100;
  if (ratio === 1 && beam === 1 && height === 1) return;
  for (let i = 0; i < positions.length; i += 3) {
    positions[i] = (positions[i] ?? NaN) * ratio * beam;
    positions[i + 1] = (positions[i + 1] ?? NaN) * ratio * height;
    positions[i + 2] = (positions[i + 2] ?? NaN) * ratio;
    if (beam === 1 && height === 1) continue;
    const x = (normals[i] ?? NaN) / beam,
      y = (normals[i + 1] ?? NaN) / height,
      z = normals[i + 2] ?? NaN;
    const distance = Math.hypot(x, y, z) || 1;
    normals[i] = x / distance;
    normals[i + 1] = y / distance;
    normals[i + 2] = z / distance;
  }
}

/**
 * @param values - Models editor controls, admitted before any tier is loaded.
 * @returns One worker-owned frigate with its seven authored optical faces.
 */
async function build(values: GalleryValues): Promise<GalleryModel> {
  const recipe = { ...defaults, ...values };
  checkedGalleryValues({ fields }, recipe);
  const sections = await loadSections(recipe.lod as Level);
  const p = { ...recipe, wear: recipe.wear / 100, power: recipe.power / 100 };
  const paints = palette(p);
  const materials = new Map(Object.values(paints).map((item) => [item.material, item]));
  const lens = faceMap(),
    owners: string[] = [];
  const meshes = sections.map(({ part, material, positions, normals, indices }): GalleryMesh => {
    const finish = materials.get(material);
    if (!finish) throw Error("EF76: unknown coating " + material);
    resize(positions, normals, recipe);
    const draw = { part, ...finish, positions, normals, indices };
    if (material !== paints.light.material) return draw;
    owners.push(part);
    return { ...draw, surfaceMap: lens(positions) };
  });
  if (owners.length !== 7) throw Error("EF76: incomplete optical bank");
  return {
    presentation: "space",
    stage: { profile: "orbit" },
    meshes,
    emissionControls: [
      {
        kind: "emission",
        id: "power",
        path: ["engines"],
        label: "Engine power",
        initial: p.power,
        durationTicks: 32,
        parts: owners,
        ratings: [{ material: paints.light.material, rgb: 0x6ec8ff, emission: 4 }],
      },
    ],
    facts: {
      LOD: recipe.lod,
      Triangles: meshes.reduce((total, m) => total + m.indices.length / 3, 0),
      Length: recipe.length + " m",
      Source: "Daniel (DanielAndersson) · CC BY 4.0",
    },
  };
}

export const frigateGallery: GalleryBuilder = {
  id: "ef76-nebulon-b",
  name: "EF76 Nebulon-B Frigate",
  description:
    "Rebel convoy escort and medical frigate. A narrow spar connects the deep forward keel to a stern with seven individually mapped engine faces.",
  category: "Vehicles",
  tags: ["Star Wars", "Spacecraft", "Rebel Alliance", "EF76", "Nebulon-B", "Frigate"],
  fields,
  presets: [
    {
      name: "Fleet escort",
      description: "The reference proportions, ivory enamel and warm ochre markings.",
      values: defaults,
    },
    {
      name: "Medical refit",
      description: "White finish, red markings and a broader hull.",
      values: { ...defaults, hull: 0xe8e5db, accent: 0xb53629, breadth: 108, wear: 14, power: 37 },
    },
    {
      name: "Long patrol",
      description: "Cool metal, slate panels and weathered plates.",
      values: {
        ...defaults,
        hull: 0x889598,
        accent: 0x365565,
        length: 326,
        depth: 93,
        breadth: 94,
        wear: 80,
        power: 88,
      },
    },
    {
      name: "Survey vessel",
      description: "Deep slate hull with amber identification panels.",
      values: {
        ...defaults,
        hull: 0x526270,
        accent: 0xe9973d,
        length: 268,
        depth: 108,
        wear: 25,
        power: 100,
      },
    },
  ],
  build,
};
