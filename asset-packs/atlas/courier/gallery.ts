import { applyPose, type GalleryBuilder } from "@scenurgy/asset-sdk";
import { buildGalleryFixture } from "@scenurgy/asset-sdk/gallery-provider";
/** Viewer-only examples and controls for the pack-owned Kestrel courier builder. */
export default {
  id: "kestrel",
  featured: true,
  name: "Kestrel courier",
  description:
    "Inspect the Atlas freighter’s asymmetrical cargo pods, docking collar and twin drives.",
  category: "Vehicles",
  tags: ["Authored", "Courier", "GLB"],
  fields: [
    {
      key: "livery",
      label: "Livery",
      kind: "select",
      options: [
        {
          value: "survey",
          label: "Survey",
        },
        {
          value: "rescue",
          label: "Rescue",
        },
      ],
    },
    {
      key: "lod",
      label: "Geometry detail",
      kind: "select",
      options: [
        {
          value: "near",
          label: "Refined",
        },
        {
          value: "far",
          label: "Coarse",
        },
      ],
    },
  ],
  presets: [
    {
      name: "Survey flight",
      description: "Refined hull, grey survey enamel and ochre cargo pods.",
      values: {
        livery: "survey",
        lod: "near",
      },
    },
    {
      name: "Rescue patrol",
      description: "Coarse hull with rescue red enamel and pale cargo pods.",
      values: {
        livery: "rescue",
        lod: "far",
      },
    },
  ],
  async build(values) {
    const { linkAtlasCourier, atlasManifest, bundledKestrelSource, kestrelDesign } = await import(
      "../index"
    );
    return buildGalleryFixture(
      atlasManifest,
      (pin) => linkAtlasCourier(pin, bundledKestrelSource),
      { design: kestrelDesign, livery: String(values.livery) },
      values.lod === "near" ? 0 : 1,
      1,
      {
        "atlas:surveyEnamel": { rgb: 0x9eafb6, roughness: 0.34, metallic: 0.27 },
        "atlas:rescueEnamel": { rgb: 0xa93e2b, roughness: 0.33, metallic: 0.22 },
        "atlas:ochreCargo": { rgb: 0xb8662e, roughness: 0.43, metallic: 0.15 },
        "atlas:arcticCargo": { rgb: 0xd1c6a5, roughness: 0.46, metallic: 0.16 },
        "atlas:alloy": { rgb: 0x5d6973, roughness: 0.38, metallic: 0.66 },
        "atlas:glass": { rgb: 0x34666c, roughness: 0.2, metallic: 0.38 },
        "atlas:emitter": { rgb: 0x409e9e, roughness: 0.32, metallic: 0.29 },
      },
      {
        preview(_settings, stock) {
          const canopy = stock.parts.find((p) => p.id === "canopy" && p.type === "atlas:Canopy");
          if (!canopy) throw Error("Missing Kestrel glazing");
          // This is the authored aft cross-section in the canopy's own
          // coordinate system. Its pin is just below both hull skins; a pivot
          // at the middle of the bounding box would bury the rear of the part.
          const pivot = applyPose([0, 0.16, -1.43], canopy.pose);
          return {
            joints: [
              {
                id: "lift",
                path: [canopy.id],
                label: "Canopy inspection",
                initial: 0,
                durationTicks: 96,
                motions: [
                  {
                    root: canopy.id,
                    kind: "hinge",
                    pivot,
                    axis: [1, 0, 0],
                    radians: (-52 * Math.PI) / 180,
                  },
                ],
              },
            ],
          };
        },
      },
    );
  },
} satisfies GalleryBuilder;
