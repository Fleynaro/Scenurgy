import type { GalleryBuilder, GalleryField } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { carrierFields, levels } from "../../shared/carrier-gallery";
import { decodeHandParameters, defaults, liveries, providenceDesign, ranges } from "./parameters";

const exteriorFields = carrierFields(ranges, liveries, {
  bridge: "Height of the aft command spire above the hull.",
  hangar:
    "Slide the segmented blast doors on the hull; stock and flight clearance follow the same travel.",
  insignia: "Separatist insignia",
});

const initialFields = exteriorFields.map((f) => {
  const labels: Record<string, string> = {
    bayOpening: "Initial hangar opening",
    engineGlow: "Initial engine glow",
    runningLights: "Initial running lights",
  };
  return labels[f.key]
    ? {
        ...f,
        label: labels[f.key]!,
        group: "Initial state",
        help: "Preset value at construction. Use Interact to operate the built ship.",
      }
    : f;
});

const inspectionFields: readonly GalleryField[] = [
  {
    key: "embeddedLevels",
    kind: "toggle",
    label: "Embed bridge and escape-pod levels",
    group: "Interior",
  },
  {
    key: "interiorView",
    kind: "select",
    label: "Inspection camera",
    group: "Interior",
    options: [
      { value: "exterior", label: "Exterior" },
      { value: "grievous", label: "Grievous bridge" },
      { value: "dooku", label: "Dooku observation salon" },
      { value: "escape", label: "Escape-pod gallery" },
      { value: "grievous-bow", label: "Grievous: look across bow" },
      { value: "dooku-bow", label: "Dooku: look across bow" },
    ],
  },
];

const standard = {
  ...defaults,
  embeddedLevels: false,
  dressedHangar: false,
  interiorView: "exterior",
  seed: 1729,
  lod: "near",
} as const;

/** The flagship and two editable Providence-class configurations use the same production operation. */
export default {
  id: "invisible-hand",
  name: "Invisible Hand",
  description:
    "A Providence-class Separatist flagship with a rounded prow, tall command spire and open lateral hangars.",
  category: "Vehicles",
  tags: ["Star Wars", "Separatist", "Providence", "Spacecraft", "Capital ship", "Procedural"],
  featured: true,
  fields: [
    ...initialFields,
    ...inspectionFields.map((field) =>
      field.key === "interiorView" && field.kind === "select"
        ? { ...field, options: [...field.options, { value: "hangar", label: "Main hangar" }] }
        : field,
    ),
    {
      key: "dressedHangar",
      label: "Original Levels hangar dressing",
      kind: "toggle",
      group: "Interior",
      help: "Add the original Episode III parked craft, droids and maintenance equipment at Near/Mid.",
    },
  ],
  previousSettings: [
    {
      fields: exteriorFields,
      additions: { embeddedLevels: false, interiorView: "exterior", dressedHangar: false },
      alsoDestructible: true,
    },
    {
      fields: [...exteriorFields, ...inspectionFields],
      additions: { dressedHangar: false },
      alsoDestructible: true,
    },
  ],
  presets: [
    {
      name: "Invisible Hand",
      description:
        "A 1,088 m flagship with a blue hull ribbon, teardrop prow markings and open hangars.",
      values: standard,
    },
    {
      name: "Embedded decks",
      description:
        "Fit the two bridges and escape-pod gallery in the actual ship. Select an interior camera to inspect them.",
      values: { ...standard, embeddedLevels: true, interiorView: "grievous" },
    },
    {
      name: "Dressed main hangar",
      description: "The original Levels arrangement with parked Eta-2s, MTT and service equipment.",
      values: { ...standard, dressedHangar: true, interiorView: "hangar" },
    },
    {
      name: "Blockade stripes",
      description: "Blue and yellow flank stripes with the hangar doors half retracted.",
      values: { ...standard, livery: "blockade", bayOpening: 50, seed: 911 },
    },
    {
      name: "Graphite patrol",
      description: "Dark lacquer, shuttered hangars and dim drives with the navigation lights off.",
      values: {
        ...standard,
        livery: "graphite",
        bayOpening: 0,
        engineGlow: 18,
        runningLights: false,
        insignia: false,
        panelDensity: 40,
        seed: 2603,
      },
    },
  ],
  /** @param values - Validated editor controls. @returns The chosen LOD in the production provider's metre frame. */
  async build(values) {
    const [{ starWarsManifest, linkProvidence }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, interiorView, dressedHangar, ...params } = values;
    const view =
      interiorView === "grievous-bow"
        ? "grievous"
        : interiorView === "dooku-bow"
          ? "dooku"
          : interiorView;
    const bridgeInspection =
      params.embeddedLevels === true && (view === "grievous" || view === "dooku")
        ? view
        : undefined;
    const level = levels.findIndex((entry) => entry.value === lod) as 0 | 1 | 2;
    const extent = Number(params.length);
    const exterior = await buildGalleryProvider(
      starWarsManifest,
      linkProvidence,
      {
        ...params,
        runningLights: true,
        design: providenceDesign,
        ...(bridgeInspection ? { bridgeInspection } : {}),
      },
      level,
      Number(seed),
      finishes(Number(params.engineGlow), Number(params.panelDensity)),
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
    const shape = decodeHandParameters(params);
    const { buildEmbeddedHandHangar, handHangarStage } = await import("./embedded-hangar");
    const hangar = await buildEmbeddedHandHangar(level, shape, dressedHangar === true);
    const { handSystems, handInitialLamps } = await import("./live-systems");
    const hull = {
      ...exterior,
      ...handSystems(exterior, shape),
      meshes: [...handInitialLamps(exterior, shape.runningLights), ...hangar],
      ...(dressedHangar === true && {
        facts: {
          ...exterior.facts,
          "Hangar dressing": level === 2 ? "Simplified at Far" : "Episode III Levels",
        },
      }),
      ...(interiorView === "hangar" && { stage: handHangarStage(shape) }),
    };
    if (!shape.embeddedLevels) return hull;
    const { buildHandRooms, handRoomStage } = await import("./embedded-rooms");
    const rooms = await buildHandRooms(level, shape, bridgeInspection);
    return {
      ...hull,
      meshes: [...hull.meshes, ...rooms],
      facts: { ...hull.facts, "Embedded rooms": 3 },
      ...(view === "grievous" || view === "dooku" || view === "escape"
        ? { stage: handRoomStage(view, shape, view !== interiorView) }
        : {}),
    };
  },
} satisfies GalleryBuilder;
