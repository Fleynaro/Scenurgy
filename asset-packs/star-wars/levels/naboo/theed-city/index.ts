import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryGeometryQuality,
  type GalleryValues,
  type GalleryStage,
} from "@scenurgy/asset-sdk";
import { defaults, fields, type TheedControls } from "./controls";
import { originalCard } from "./original";
export * from "./original";
import { Mason } from "./kit";
import { planTheed, type Piece, type Route, type Module, type TheedPlan } from "./plan";
import { court } from "./gardens";
import { quay, waterline } from "./quay";
export { quay, waterline, shutters } from "./quay";
import { bridge, compass, flight, overlook } from "./route";
import { gallery, gate } from "./arcade";
export { domains, defaults, fields, resolveTheed, type TheedControls } from "./controls";
export {
  mouth,
  placePiece,
  connect,
  planTheed,
  type Module,
  type Station,
  type Route,
  type Piece,
  type TheedPlan,
} from "./plan";
export { Mason, Jig, budget } from "./kit";
export { theedSymbols } from "./identity";
export { pillar, arcade, panes, standard, lamp, gate, gallery } from "./arcade";
export { dome, bed, elevation, palazzo, court } from "./gardens";
export { cascade, railing, rosette, bridge, compass, flight, overlook } from "./route";

/** The same module functions serve one-piece inspections and full routes.
 * No preset-dependent mesh files or worker state are retained. */
const emit: Record<Piece, (k: Mason, m: Module) => void> = {
  terrace: court,
  bridge,
  compass,
  gate,
  gallery,
  flight,
  plaza: court,
  overlook,
};
export async function buildTheed(
  input: Partial<TheedControls> = {},
  only?: Piece | Route,
  quality: GalleryGeometryQuality = "standard",
) {
  const plan = planTheed(input, only),
    k = new Mason(plan, quality);
  for (const m of plan.pieces) {
    k.begin(m);
    emit[m.kind](k, m);
    if (plan.coast) quay(k, m);
  }
  if (plan.coast) waterline(k);
  return k.finish();
}
/** The light pair follows the actual loggia whatever its place in the route.
 * A photometric change never touches any mortar or copper recipe. */
function stage(plan: TheedPlan): GalleryStage {
  const { c } = plan,
    room = plan.pieces.find((m) => m.kind === "gallery");
  return {
    profile: "landscape",
    sky: "day",
    floor: "none",
    elevation: 0.71,
    intensity: 1.09,
    atmosphere: { phase: c.phase, visibility: 480 },
    ...(room && c.lamps
      ? {
          lights: [0.25, 0.75].map((t) => ({
            at: room.entry.p(0, c.head - 0.19, t * room.length),
            color: 0xffdb99,
            range: 10,
            intensity: 52 * c.lamps,
          })),
        }
      : {}),
  };
}
const examples: readonly [string, string, Partial<TheedControls>][] = [
  ["Canal procession", "Diagonal double gate, side overlook and a high square.", {}],
  [
    "Western stair",
    "Left bend, stairs before the loggia; no side spur.",
    {
      turn: -1,
      ascentFirst: 1,
      spur: 0,
      seed: 259,
      bays: 3,
      rise: 3.2,
      tiers: 4,
      stone: 0xc79972,
      roof: 0x47756c,
      glaze: 0.85,
      falls: 2,
      phase: 0.32,
    },
  ],
  [
    "Long axial court",
    "Straight approach, long arcade and a low water stair.",
    {
      turn: 0,
      ascentFirst: 0,
      spur: 1,
      bays: 5,
      pitch: 4.7,
      width: 4.8,
      tiers: 2,
      trees: 4,
      crown: 0.65,
      falls: 1,
      phase: 0.36,
    },
  ],
  [
    "Survey by seed",
    "Change the seed to reroute the gate, steps and side arm.",
    { turn: -2, ascentFirst: -1, spur: -1, seed: 47 },
  ],
];
const pieces: readonly [Piece, string, string[]][] = [
  [
    "terrace",
    "Cascade terrace",
    [
      "Court",
      "Gardens",
      "Cascade",
      "Roofline",
      "balusters",
      "pool",
      "stone",
      "trim",
      "roof",
      "tile",
      "head",
      "lamps",
      "seed",
    ],
  ],
  ["bridge", "Canal bridge", ["Viaduct", "pool", "stone", "trim"]],
  ["compass", "Octagonal court", ["turn", "seed", "balusters", "tile", "stone", "trim", "lamps"]],
  [
    "gate",
    "Bronze double gate",
    ["Gate", "head", "stone", "trim", "roof", "banner", "arch", "ring", "lamps"],
  ],
  [
    "gallery",
    "Window loggia",
    ["Loggia", "Arcade", "seed", "head", "stone", "trim", "roof", "tile", "lamps"],
  ],
  ["flight", "Processional stairs", ["Steps", "stone", "trim", "tile", "lamps"]],
  [
    "plaza",
    "Upper square",
    [
      "Court",
      "Gardens",
      "Roofline",
      "balusters",
      "head",
      "seed",
      "stone",
      "trim",
      "roof",
      "tile",
      "banner",
      "Arcade",
      "lamps",
    ],
  ],
  ["overlook", "Belvedere", ["balusters", "stone", "trim", "tile", "arch", "ring", "head"]],
];
/** All variants are parameter deltas. Standalone controls are projected,
 * never reapplied to a different master recipe behind the user's back. */
function card(kind?: Piece, name?: string, groups?: string[]): GalleryBuilder {
  const controls = fields.filter(
    (f) =>
      !groups ||
      groups.includes(f.key) ||
      groups.includes(f.group ?? "") ||
      ["lod", "width", "phase", "patina", "polish"].includes(f.key),
  );
  const build = async (v: GalleryValues, q: GalleryGeometryQuality) => {
    const params = checkedGalleryValues({ fields: controls }, v);
    const { model, plan } = await buildTheed(params as Partial<TheedControls>, kind, q);
    return { ...model, stage: stage(plan) };
  };
  return {
    id: kind ? "theed-city-" + kind : "theed-city-canal",
    name: name ? "Theed · " + name : "Theed · Canal Quarter",
    category: "Levels",
    heavy: !kind || kind === "terrace" || kind === "plaza",
    tags: ["Star Wars", "Theed", "Naboo", "canal", "modular", kind ?? "quarter"],
    description: kind
      ? "Independent Theed architecture with measured Levels connections."
      : "A walkable water stair, oblique gate, colonnaded passage and terraced skyline. Route or recombine every module.",
    fields: controls,
    geometryQuality: true,
    presets: examples.slice(0, kind ? 2 : 4).map(([label, description, changes], i) => {
      const settings = {
        ...defaults,
        ...changes,
        ...(kind && i ? { head: 4.2, width: 4.8, arch: 0.64, balusters: 0.63, open: 0.4 } : {}),
      };
      return {
        name: kind ? (i ? "Wide opening" : "Standard span") : label,
        description: kind ? "Editable " + name : description,
        values: Object.fromEntries(
          controls.map((f) => [f.key, settings[f.key as keyof TheedControls]]),
        ),
      };
    }),
    build: (v) => build(v, "standard"),
    buildGeometry: (v, context) => build(v, context.geometryQuality),
  };
}
export const theedCityCards: readonly GalleryBuilder[] = [
  originalCard,
  card(),
  ...pieces.map(([kind, name, groups]) => card(kind, name, groups)),
];
