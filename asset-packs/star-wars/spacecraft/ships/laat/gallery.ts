import type {
  GalleryBuilder,
  GalleryStage,
  GalleryValues,
  GalleryBuildContext,
} from "@scenurgy/asset-sdk";
import { galleryArticulation } from "../../shared/articulation";
import { baySides, emitterId, flank, leaves, panelId } from "./layout";
import { starKey } from "../cruiser/identity";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { defaults, liveries, ranges } from "./parameters";
import {
  decodeInspection,
  metric,
  stations,
  stationRanges,
  stationDefaults,
  type InspectionControls,
} from "./stations";
import { shift } from "./round";
import type { Vec3 } from "@scenurgy/contracts";

const standard = {
  ...defaults,
  ...stationDefaults,
  view: "ship",
  seed: 1729,
  lod: "near",
} as const;

const viewNames = {
  ship: "Entire transport",
  tandem: "Tandem glazing",
  forward: "Forward seat",
  upper: "Elevated seat",
  port: "Port globe",
  starboard: "Starboard globe",
  observer: "Inside starboard globe",
  portObserver: "Inside port globe",
};
const stationLabels = {
  forwardSlide: "Forward seat travel",
  upperSlide: "Aft seat travel",
  podSlide: "Globe seat travel",
  bolsterWidth: "Cushion width",
  panelArc: "Console sweep",
  canopyOpacity: "Canopy opacity",
  podOpacity: "Globe opacity",
  displayPower: "Panel illumination",
};
/** @param p - Geometry controls. @param view - Inspector camera, not a recipe input.
 * @returns A scaled, orbit-lit presentation. Missing pods cannot leave
 * the camera floating in empty space. The lamp rig is live, not baked. */
function stage(p: InspectionControls, view: string): GalleryStage {
  const scale = p.length / 17.69;
  const camera = (a: Vec3, b: Vec3, fov: number): GalleryStage["camera"] => [
    ...metric(a, scale),
    ...metric(b, scale),
    fov,
  ];
  let shot: GalleryStage["camera"];
  const all = stations(p);
  if (view === "tandem") shot = camera([3.91, 7.87, 6.97], [0, 4.28, 4.34], 0.55);
  const lookingOut = view === "observer" || view === "portObserver";
  const name = view === "observer" ? "starboard" : view === "portObserver" ? "port" : view;
  const room = all.find((f) => f.name === name);
  if (room) {
    if (room.pod && !lookingOut) {
      const sign = Math.sign(room.mount[0]);
      shot = camera(
        shift(room.mount, [sign * 1.6, 1.076, 1.921]),
        shift(room.mount, [0, 0.216, 0.081]),
        0.86,
      );
    } else {
      // The aft sill is taller. Lift the gaze above its red saddle so the
      // horizon remains visible while the panel stays in the lower frame.
      const target = room.name === "upper" ? 0.627 : 0.38;
      shot = camera(room.eye, shift(room.mount, [0, target, room.pod ? 0.545 : 0.658]), 1.19);
    }
  }
  return {
    profile: "orbit",
    intensity: 1.23,
    ...(shot ? { camera: shot } : {}),
    lights: all
      .filter((f) => (room?.pod ? f.pod : !f.pod))
      .map((f) => ({
        at: metric(shift(f.mount, [0.12, 0.696, 0.276]), scale),
        color: 0xcce3ff,
        range: 1.48 * scale,
        intensity: 0.194 * scale * scale,
      })),
  };
}
/** One card, one opt-in inspection provider. World and temple consumers
 * continue to select their original installation and archive geometry. */
export default {
  id: "laat-gunship",
  name: "Republic Gunship LAAT/i",
  description:
    "Inspect the tandem cockpits, sloping wings and open troop bay of a Republic gunship.",
  category: "Vehicles",
  tags: ["Star Wars", "Republic", "Gunship", "Troop transport", "Procedural"],
  featured: true,
  fields: [
    {
      key: "length",
      kind: "range",
      label: "Hull length",
      group: "Airframe",
      unit: "m",
      ...ranges.length,
    },
    {
      key: "wingspan",
      kind: "range",
      label: "Wingspan",
      group: "Airframe",
      unit: "%",
      ...ranges.wingspan,
      help: "Wingtip span relative to the standard airframe at this length.",
    },
    {
      key: "doorOpening",
      kind: "range",
      label: "Troop bay opening",
      group: "Airframe",
      unit: "%",
      ...ranges.doorOpening,
    },
    { key: "sidePods", kind: "toggle", label: "Side pods", group: "Airframe" },
    {
      key: "livery",
      kind: "select",
      label: "Livery",
      group: "Exterior",
      options: liveries.map((value) => ({
        value,
        label: value.charAt(0).toUpperCase() + value.slice(1),
      })),
    },
    {
      key: "weathering",
      kind: "range",
      label: "Weathering",
      group: "Exterior",
      unit: "%",
      ...ranges.weathering,
    },
    { key: "runningLights", kind: "toggle", label: "Running lights", group: "Exterior" },
    ...(Object.keys(stationRanges) as (keyof typeof stationRanges)[]).map((key) => ({
      key,
      kind: "range" as const,
      label: stationLabels[key],
      group: "Cabins",
      unit: key === "panelArc" ? "°" : key.endsWith("Slide") || key === "bolsterWidth" ? "cm" : "%",
      ...stationRanges[key],
    })),
    {
      key: "view",
      kind: "select",
      group: "Representation",
      label: "Inspection camera",
      options: Object.entries(viewNames).map(([value, label]) => ({ value, label })),
    },
    {
      key: "seed",
      kind: "range",
      label: "Variation seed",
      group: "Exterior",
      min: 1,
      max: 99999,
      step: 1,
    },
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    {
      name: "Republic transport",
      description:
        "Crimson markings, paired side pods and a fully open troop bay on the 17.69 m transport.",
      values: standard,
    },
    {
      name: "Cobalt patrol",
      description: "A freshly painted cobalt gunship with both troop bay doors closed.",
      values: { ...standard, livery: "cobalt", doorOpening: 0, weathering: 18, seed: 911 },
    },
    {
      name: "Field medevac",
      description:
        "A shorter, weathered ochre transport with its side pods removed and doors partly open.",
      values: {
        ...standard,
        length: 16.8,
        wingspan: 94,
        doorOpening: 65,
        sidePods: false,
        livery: "ochre",
        weathering: 82,
        runningLights: false,
        seed: 2603,
      },
    },
    {
      name: "Padded tandem",
      description: "Both empty chairs and dashboard housings under lightly tinted glazing.",
      values: {
        ...standard,
        view: "tandem",
        canopyOpacity: 12,
        displayPower: 89,
        bolsterWidth: 55,
        upperSlide: 4,
      },
    },
    {
      name: "Observation blister",
      description: "Starboard viewing globe with curved instrument shelf and twin handrests.",
      values: { ...standard, view: "starboard", podOpacity: 10, panelArc: 45, podSlide: 3 },
    },
  ],
  /** @param values - Checked controls, including the editor's seed and LOD. @returns Owned display buffers. */
  build: (values) => buildShip(values),
  buildGeometry: buildShip,
} satisfies GalleryBuilder;

/** @param values - Authored controls and camera distance.
 * @param context - Presentation-only geometry budget. Preserve the same
 * verified recipe, stage, joints and materials across device profiles.
 * @returns Fresh inspection geometry with the existing live controls. */
async function buildShip(values: GalleryValues, context?: GalleryBuildContext) {
  const { inspectionManifest, linkInspection, inspectionFinishes } = await import("./inspection");
  const { seed = 1729, lod = "near", view = "ship", ...params } = values;
  const p = decodeInspection(params);
  const closed = leaves(0),
    open = leaves(100);
  // Sample the same two end stops as the physical survey, not a
  // guessed percentage of the hull or an individual panel width.
  const sliders = galleryArticulation(
    baySides.map((side) => ({
      path: [flank(side)],
      id: "troop-door",
      label: side < 0 ? "Port boarding panels" : "Starboard boarding panels",
      durationTicks: 78,
      initial: p.doorOpening / 100,
      motions: closed.map((leaf, i) => {
        const end = open[i];
        if (!end) throw Error("Incomplete door travel");
        return {
          kind: "translate" as const,
          root: panelId(side, i),
          delta: metric([0, 0, end.lo - leaf.lo], p.length / 17.69),
        };
      }),
    })),
  );
  const model = await buildGalleryProvider(
    await inspectionManifest(),
    linkInspection,
    { ...p },
    levels.findIndex((level) => level.value === lod),
    Number(seed),
    inspectionFinishes(p),
    undefined,
    "standard",
    (stock) => {
      sliders.capture(stock);
    },
    context?.geometryQuality,
  );
  return {
    ...sliders.publish(model),
    stage: stage(p, String(view)),
    emissionControls: [
      {
        kind: "emission" as const,
        id: "power",
        path: ["engines"],
        label: "Engine power",
        durationTicks: 32,
        initial: 0,
        coldReflectance: 0.055,
        parts: baySides.map(emitterId),
        ratings: [{ material: starKey("laatCabin.drive"), emission: 2.35, rgb: 0x88e9fa }],
      },
    ],
  };
}
