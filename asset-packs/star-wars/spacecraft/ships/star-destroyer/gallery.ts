import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { defaults, imperialDesign, ranges } from "./parameters";

/** Match the pack's fleet seed and keep plating fixed when comparing doors or lighting. */
const standard = { ...defaults, seed: 1729, lod: "near" } as const;

/** The inspection edition shares the cruiser controls and budget but has its own digest. */
export default {
  id: "star-destroyer",
  name: "Imperial Star Destroyer",
  description:
    "Inspect the wedge-shaped hull, command tower and ventral hangar of an Imperial Star Destroyer.",
  category: "Vehicles",
  tags: ["Star Wars", "Empire", "Spacecraft", "Capital ship", "ISD", "Procedural"],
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
      key: "hangarOpen",
      kind: "range",
      label: "Hangar opening",
      group: "Hull",
      unit: "%",
      ...ranges.hangarOpen,
      help: "Switch to the underside view to watch the doors uncover the ventral hangar.",
    },
    {
      key: "panelDensity",
      kind: "range",
      label: "Panel density",
      group: "Exterior",
      unit: "%",
      ...ranges.panelDensity,
      help: "Vary the amount of secondary plating while keeping the main hull shape.",
    },
    { key: "engineGlow", kind: "toggle", label: "Engine glow", group: "Exterior" },
    { key: "runningLights", kind: "toggle", label: "Running lights", group: "Exterior" },
    {
      key: "seed",
      kind: "range",
      label: "Variation seed",
      min: 1,
      max: 99999,
      step: 1,
      group: "Exterior",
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
      name: "Imperial fleet",
      description: "A 1,600 m ship with the ventral hangar open and both lighting circuits on.",
      values: standard,
    },
    {
      name: "Sealed hangar",
      description: "The same ship with the hangar doors closed beneath the hull.",
      values: { ...standard, hangarOpen: 0 },
    },
    {
      name: "Silent running",
      description: "An open hangar with dark engine outlets and running lights switched off.",
      values: { ...standard, engineGlow: false, runningLights: false },
    },
  ],
  /** @param values - Checked editor assignments, including the seed and requested LOD.
   * @returns Validated, transferable meshes in local metres, with their original surface bindings.
   */
  async build(values) {
    const [{ starWarsManifest }, { finishes }, { linkInspection }] = await Promise.all([
      import("../../../index"),
      import("./materials"),
      import("./refit"),
    ]);
    const { seed, lod, ...params } = values;
    // One ship length on either side of the origin encloses the full silhouette at every scale.
    const extent = Number(params.length);
    const level = levels.findIndex((entry) => entry.value === lod) as 0 | 1 | 2;
    const exterior = await buildGalleryProvider(
      // Same control and slot vocabulary, distinct installation digest:
      // a historical world must never silently acquire the new geometry.
      { ...starWarsManifest, version: starWarsManifest.version + "-imperial.3" },
      linkInspection,
      { ...params, design: imperialDesign },
      level,
      Number(seed),
      finishes,
      { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    );
    const { mountImperialHangars } = await import("./embedded-hangars");
    const lit = params.runningLights === true;
    const docked = mountImperialHangars(exterior, level, extent, lit);
    const { mountImperialBridge } = await import("./command-bridge");
    return mountImperialBridge(docked, level, { length: extent, runningLights: lit });
  },
} satisfies GalleryBuilder;
