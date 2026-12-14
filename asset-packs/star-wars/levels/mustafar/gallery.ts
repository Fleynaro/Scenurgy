import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryStage,
  type GalleryTextureQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { levelView } from "../shared/view";
import { interiorStage, type InteriorCamera } from "../shared/interior-stage";
import {
  components,
  fieldsFor,
  valuesFor,
  read,
  type Component,
  type Detail,
  type Edits,
  type Settings,
} from "./recipe";
import { buildMustafar, survey } from "./layout";
import { buildMustafarPart } from "./modules";
import { terrainStage } from "./terrain";
import { councilDepth } from "./rooms";

const catalog: Record<Component, readonly [string, string, Edits]> = {
  courtyard: [
    "Landing apron",
    "Four-way transfer court between the landing bridge, lookout, processing gallery and entrance.",
    { railHeight: 1.25, lavaDrop: 16 },
  ],
  dispatch: [
    "Droid operations control",
    "Glazed, octagonal control lookout by the landing platform.",
    { observation: 6.5, bankCount: 5 },
  ],
  separator: [
    "Metal centrifuge",
    "Independent extraction column with radial feed and separate collar stages.",
    { stageCount: 7, drum: 30 },
  ],
  plant: [
    "Main collection plant",
    "High work floor with a centrifuge, control stations and perimeter spires.",
    { drum: 32, spires: 6 },
  ],
  liftway: [
    "High gallery ramp",
    "Sloped plant access with horizontal thresholds.",
    { length: 22, gantryRise: 5 },
  ],
  conference: [
    "Separatist Council conference room",
    "A chamfered table, high backs and a three-sided band of outward-raked glazing.",
    { seats: 5, splay: 0.25, conferenceWidth: 10 },
  ],
  operations: [
    "Separatist Council war room",
    "Three-door control hub with grouped consoles and wall instruments.",
    { chamberWidth: 22, chamberDepth: 18, consoleBanks: 3 },
  ],
  portal: [
    "Sliding blast door",
    "Recessed paired leaves with one local opening control.",
    { gateWidth: 4, gateHeight: 3.6 },
  ],
  corridor: [
    "Entrance corridor",
    "Ribbed approach gallery with paired floor and ceiling insets.",
    { passageWidth: 7.6, passageDepth: 19, fixturePitch: 1.7 },
  ],
  landing: [
    "Landing platform",
    "Radial plated deck with a straight bridge chord.",
    { padRadius: 20, padSectors: 26 },
  ],
  bridge: [
    "Approach bridge",
    "Dry level passage with rails and linked uprights.",
    { length: 23, fixturePitch: 1.9 },
  ],
  balcony: [
    "Outer balcony junction",
    "Mirrored turn or tee. Blank sides have real guards.",
    { tee: true, turnLeft: true },
  ],
  conduit: [
    "Collector conduit",
    "Horizontal service trunk with a narrow, continuous working surface.",
    { length: 21, pipeRadius: 2.1 },
  ],
  collector: [
    "Collection arm",
    "Collector vanes and annular work platform at the end of the conduit.",
    { armHeight: 9, finCount: 9 },
  ],
  slope: [
    "Bank access ramp",
    "Walkable adapter to the lower basalt shelf with two flat landings.",
    { length: 9, railHeight: 1.2 },
  ],
  chair: [
    "Council chair",
    "Raised back, arm rests and a continuous pedestal.",
    { backHeight: 1.5 },
  ],
  table: [
    "Council table",
    "Segmented instrument surface with a luminous centre strip.",
    { seats: 5, tableWidth: 3 },
  ],
  console: [
    "Control terminal",
    "Raked instrument panel and tactile key clusters.",
    { bankCount: 5, screenHeight: 0.96 },
  ],
  light: [
    "Vertical luminaire",
    "Inspection lamp, shield, lens and end caps.",
    { lampLength: 1.2, lampWidth: 0.18 },
  ],
  window: [
    "Raked window bay",
    "Thermal pane, lateral posts and vented return.",
    { paneWidth: 4.6, paneHeight: 2.6 },
  ],
};
const views = [
  "Mining complex",
  "Conference table",
  "War room",
  "Entrance tunnel",
  "Collection arm",
  "Bank access",
  "Landing approach",
  "Droid operations",
  "Main collection plant",
  "High crossing",
] as const;

/** Derive cameras from the edited working dimensions, rather than aiming
 * through the table or past a wall when a director changes room length. */
function room(kind: Component, c: Settings): GalleryStage {
  const [width, depth] =
    kind === "conference"
      ? [c.conferenceWidth, councilDepth(c)]
      : kind === "operations"
        ? [c.chamberWidth, c.chamberDepth]
        : [c.passageWidth, c.passageDepth];
  if (kind === "dispatch")
    return interiorStage({
      width: 2 * c.observation,
      depth: 2 * c.observation,
      height: 4.5,
      camera: [-0.32, 1.75, -c.observation + 0.83, 1, 1.67, c.observation, 1.13],
      cutaway: c.cutaway,
      tint: 0xffba94,
      accent: 0xffdaae,
      glow: c.intensity * 1.5,
      intensity: 1.4,
    });
  if (kind !== "conference" && kind !== "corridor" && kind !== "operations") {
    const span = Math.max(c.length / 14, 0.57);
    const posts = c.padRadius / 17;
    // A pier may extend to a much deeper river datum. The junction view
    // focuses on the working rail, not on the invisible foot of the pier.
    const cameraByPart: Record<typeof kind, InteriorCamera> = {
      courtyard: [6.97, 5.1, 7.92, 0, -0.5, 0, 1.02],
      separator: [14, 13, c.drum + c.lavaDrop + 7, 0, (c.drum - c.lavaDrop) / 2 + 1, 0, 1.08],
      plant: [-28, 20, 31, 0, 6, 0, 1.22],
      liftway: [9 * span, 3.91 * span, -9 * span, 0, -c.gantryRise / 2, 0, 1.17],
      chair: [1.56, 1.32, 1.94, 0, 0.67, 0, 0.77],
      table: [3.5, 3.8, 2.3 + c.seats * c.spacing * 0.55, 0, 0.5, 0, 1.03],
      console: [1.38, 1.7, 2.41, 0, 0.84, 0, 0.81],
      light: [0.31 * c.lampLength, 0.23 * c.lampLength, 1.38 * c.lampLength, 0, 0, 0, 0.94],
      window: [1.39, 2.44, 6.4, 0, 2.36, 0, 0.83],
      portal: [1.28, 2.2, 6.66, 0, 2.49, 0, 0.94],
      landing: [23 * posts, 19 * posts, 29 * posts, 0, 0, 0, 1.08],
      bridge: [9 * span, 5 * span, -8 * span, 0, 0, 0, 0.99],
      balcony: [5.16, 4.01, -6, 0, 0.5, 0, 0.93],
      conduit: [10 * span, 4.6 * span, 8 * span, 0, -1.1, 0, 1.08],
      slope: [9 * span, 4.88 * span, -9 * span, 0, -1, 0, 0.95],
      collector: [10, 8, -c.armHeight - c.lavaDrop - 1, 0, (c.armHeight - c.lavaDrop) / 2, 0, 1.04],
    };
    return { profile: "deck", floor: "none", camera: cameraByPart[kind] };
  }
  const camera: InteriorCamera =
    kind === "conference"
      ? [0, 1.78, depth / 2 - 1.23, 0, 1.32, -depth / 3, 1.1]
      : kind === "operations"
        ? [0.25, 1.82, -depth / 2 + 0.68, -2, 1.78, depth / 3, 1.1]
        : [0.22, 1.7, -depth / 2 + 0.55, 0, 1.98, depth / 3, 1.08];
  const local = interiorStage({
    width,
    depth,
    height: 4.75,
    camera,
    cutaway: c.cutaway,
    tint: 0xffa383,
    accent: 0xffc3ab,
    glow: c.intensity * 1.7,
    intensity: 1.61,
  });
  return {
    ...local,
    lights: local.lights.map((l) => ({ ...l, range: l.range * 1.5, intensity: l.intensity * 3.7 })),
  };
}
/** Two point lights fit the Gallery rig. Inside views spend both on local
 * work lights, outside views spend them on the two live river sources.
 * Never append four and silently fall back to the default orbit. */
function scene(c: Settings): GalleryStage {
  const s = survey(c);
  const ts = terrainStage({ ...c, visibility: 350 });
  const cameras: InteriorCamera[] = [
    [42, 49, 55, 25, 1, -18, 1.04],
    [0, 2.12, s.conference + councilDepth(c) / 2 - 1.52, 0, 1.21, s.north + s.d, 1.14],
    [0.25, 1.82, -s.north + 0.75, -2, 1.78, s.north, 1.16],
    [0.39, 1.76, s.apron + 0.4, 0, 1.81, s.entry, 1.08],
    [s.gallery - 1.44, 2.26, s.branch - 1.39, c.reach, 1.95, s.branch, 1.03],
    [s.bankX, 0.75, s.bankZ + 5, s.gallery, 0, s.branch, 1.04],
    [0, 2.2, s.pad + 2, 0, 1.82, s.entry, 0.85],
    [
      s.controlX + c.observation - 0.76,
      1.74,
      s.landingZ,
      s.controlX - 5,
      1.89,
      s.landingZ + 1,
      1.14,
    ],
    [39, 14, -26, s.plantX, 10, s.landingZ, 1.24],
    [
      s.upperX,
      2.02 + c.gantryRise,
      s.landingZ + 0.17,
      s.plantX,
      5 + c.gantryRise,
      s.landingZ,
      0.98,
    ],
  ];
  const camera = cameras[c.view];
  if (!camera) throw RangeError("Unknown viewing position");
  const at =
    c.view === 7
      ? s.landingZ
      : c.view === 1
        ? s.conference
        : c.view === 3
          ? s.entry - c.passageDepth / 2
          : 0;
  const stage = interiorStage({
    center: [c.view === 7 ? s.controlX : 0, 0, at],
    width: c.chamberWidth,
    depth: c.chamberDepth,
    height: 4.75,
    tint: 0xffa06d,
    accent: 0xffccb0,
    glow: c.intensity * 1.64,
  });
  const interior = (c.view >= 1 && c.view <= 3) || c.view === 7;
  const lights = stage.lights.map((l) => ({
    ...l,
    range: l.range * 1.5,
    intensity: l.intensity * 4.8,
  }));
  return interior ? { ...ts, camera, lights, intensity: 1.72 } : { ...ts, camera, intensity: 1.38 };
}

// Heavy cards use the same close review poses as the large gallery. The
// small fittings remain live. A bare URL never triggers another casting.
const previews: Partial<Record<Component, string>> = {
  conference: new URL("./conference-part.jpg", import.meta.url).href,
  operations: new URL("./operations-part.jpg", import.meta.url).href,
  corridor: new URL("./corridor-part.jpg", import.meta.url).href,
  dispatch: new URL("./dispatch-part.jpg", import.meta.url).href,
  plant: new URL("./plant-part.jpg", import.meta.url).href,
};

function card(kind: Component): GalleryBuilder {
  const previewImage = previews[kind];
  const [label, description, edits] = catalog[kind];
  const fields = fieldsFor(kind);
  return {
    id: "mustafar-" + kind,
    name: "Mustafar · " + label,
    category: "Levels",
    description,
    fields,
    tags: ["Mustafar", "Mining complex", kind, label],
    heavy: !!previewImage,
    ...(previewImage ? { previewImage } : {}),
    presets: [
      { name: "Foundry", description, values: valuesFor(kind) },
      {
        name: "Alternate fit",
        description: "Another set of dimensions on the same footprint interface.",
        values: valuesFor(kind, edits),
      },
    ],
    async build(input, project = levelView) {
      const values = checkedGalleryValues({ fields }, input);
      const lod = values.lod as Detail;
      const c = read(lod, values);
      const result = await buildMustafarPart(kind, lod, c);
      const { meshes, facts, mechanisms } = result;
      return project(
        { meshes, facts, stage: room(kind, c), ...(mechanisms ? { mechanisms } : {}) },
        result,
      );
    },
  };
}
const fields = fieldsFor("facility");
async function inspect(input: GalleryValues, quality: GalleryTextureQuality) {
  const values = checkedGalleryValues({ fields }, input);
  const lod = values.lod as Detail,
    c = read(lod, values);
  const { meshes, facts, mechanisms } = await buildMustafar(lod, c, quality);
  return { meshes, facts, mechanisms, stage: scene(c) };
}
// The landscape is not a cuttable interior prop. Keep the room-specific
// bounded fracture adapter on the individual Levels cards, not on lava.
export const facilityCard: GalleryBuilder = {
  id: "mustafar-facility",
  name: "Mustafar · Mining complex",
  category: "Locations",
  description:
    "The landing platform, council rooms, extraction gallery, collector and lava river in one connected site.",
  fields,
  heavy: true,
  previewImage: new URL("./gallery.jpg", import.meta.url).href,
  tags: ["Mustafar", "Mining complex", "Levels", "Lava", "Council", "War room"],
  presets: views.map((name, view) => ({
    name,
    description: "Inspect " + name.toLowerCase() + " in the connected complex.",
    values: valuesFor("facility", { view }),
  })),
  build: (input) => inspect(input, "standard"),
  buildInspection: inspect,
};
export const mustafarCards: readonly GalleryBuilder[] = [facilityCard, ...components.map(card)];
