import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { defaults, liveries, munificentDesign, ranges } from "./parameters";

/**
 * The seed and detail level belong to a preview job, outside the design
 * assignment. The three examples share their seeds with the provider probes.
 * Their dimensions and finishes are chosen for visual comparison here.
 */
const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** Keep human-readable names separate from the values stored by the parameter editor. */
const paints = {
  separatist: "Separatist",
  banking: "Banking Clan",
  graphite: "Graphite",
} satisfies Record<(typeof liveries)[number], string>;

/**
 * Editable examples of one class. Presets set initial values only. A change to
 * span, paint or lights always goes back to the same trusted worker operation.
 */
export default {
  id: "munificent",
  name: "Munificent-class star frigate",
  description:
    "A Separatist frigate with a broad armoured bow, exposed machinery and swept crosswings.",
  category: "Vehicles",
  tags: ["Star Wars", "Frigate", "Separatist", "Banking Clan", "Spacecraft", "Procedural"],
  featured: true,
  fields: [
    {
      key: "length",
      kind: "range",
      label: "Hull length",
      group: "Hull",
      unit: "m",
      ...ranges.length,
    },
    {
      key: "beam",
      kind: "range",
      label: "Beam",
      group: "Hull",
      unit: "%",
      ...ranges.beam,
      help: "Scale the width of the whole ship at the selected length.",
    },
    {
      key: "wingSpan",
      kind: "range",
      label: "Wing span",
      group: "Hull",
      unit: "%",
      ...ranges.wingSpan,
      help: "Change the reach of the crosswings while keeping the central hull width.",
    },
    {
      key: "finHeight",
      kind: "range",
      label: "Fin height",
      group: "Hull",
      unit: "%",
      ...ranges.finHeight,
      help: "Extend the upper and lower fins from their roots.",
    },
    {
      key: "livery",
      kind: "select",
      label: "Livery",
      group: "Exterior",
      options: liveries.map((value) => ({ value, label: paints[value] })),
    },
    { key: "insignia", kind: "toggle", label: "Insignia", group: "Exterior" },
    {
      key: "panelDensity",
      kind: "range",
      label: "Panel density",
      group: "Exterior",
      unit: "%",
      ...ranges.panelDensity,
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
    {
      key: "engineGlow",
      kind: "range",
      label: "Engine glow",
      group: "Exterior",
      unit: "%",
      ...ranges.engineGlow,
    },
    {
      key: "seed",
      kind: "range",
      label: "Variation seed",
      group: "Exterior",
      // Match the five-digit slider on the other ship previews. The worker
      // still accepts the full world seed domain when called outside the UI.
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
      name: "Munificent-class star frigate",
      description: "An 825 m Separatist frigate with weathered plating and illuminated drives.",
      values: standard,
    },
    {
      name: "Banking Clan",
      description: "Ochre markings on cleaner armour, with longer crosswings and taller fins.",
      // A little extra plan area leaves room to inspect the ochre panels
      // without pushing either dimension to the end of its slider.
      values: {
        ...standard,
        seed: 911,
        livery: "banking",
        wingSpan: 115,
        finHeight: 110,
        weathering: 25,
      },
    },
    {
      name: "Silent picket",
      description:
        "Short wings and fins, graphite paint, dim drives and no insignia or running lights.",
      // Leave a faint glow in the five drives. This shows their independent
      // emission control even when all navigation lights have gone dark.
      values: {
        ...standard,
        seed: 2603,
        livery: "graphite",
        wingSpan: 78,
        finHeight: 72,
        insignia: false,
        runningLights: false,
        engineGlow: 12,
        panelDensity: 55,
        weathering: 65,
      },
    },
  ],
  /**
   * Load the implementation only when the worker needs an actual preview.
   * @param values - Complete controls checked against the field domains above.
   * @returns Fresh validated meshes with the same slot bindings as a runtime build.
   */
  async build(values) {
    const [{ starWarsManifest, linkMunificent }, { finishes }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
    ]);
    const { seed, lod, ...params } = values;
    // The body is centred. One hull length on either side also contains the
    // widest admissible wings, which can extend beyond the nominal half-length.
    const extent = Number(params.length);
    return buildGalleryProvider(
      starWarsManifest,
      linkMunificent,
      { ...params, design: munificentDesign },
      levels.findIndex((level) => level.value === lod),
      Number(seed),
      finishes(Number(params.engineGlow), Number(params.weathering)),
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
  },
} satisfies GalleryBuilder;
