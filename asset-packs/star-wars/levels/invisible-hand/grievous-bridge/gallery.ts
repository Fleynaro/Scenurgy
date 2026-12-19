import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { interiorStage } from "../../shared/interior-stage";
import { levelView } from "../../shared/view";
import { grievousCrossDeckCamera } from "./cameras";

const cameraLocations = (
  [
    [
      "cross-deck",
      "Across the deck",
      "Shows the stepped command floor and operator stations.",
      grievousCrossDeckCamera,
    ],
    [
      "forward-visor",
      "Forward glazing",
      "Looks through the sloped forward windows.",
      [0.55, 0.94, 4.25, 0.1, 0.55, 15, 1.18],
    ],
  ] as const
).map(([id, label, description, [x, y, z, a, b, c, fov]]) => ({
  id,
  label,
  description,
  eye: [x, y, z] as const,
  target: [a, b, c] as const,
  fov,
}));

export const grievousBridgeGallery: GalleryBuilder = {
  id: "invisible-hand-command-bridge",
  category: "Levels",
  name: "Invisible Hand: Forward Command Bridge",
  description:
    "Grievous’s surveyed bridge: four deck levels, forward glazing and individually built stations.",
  tags: ["Star Wars", "Invisible Hand", "Separatist", "Command Bridge", "Interior"],
  heavy: true,
  fields: [
    {
      key: "lod",
      label: "Detail level",
      kind: "range",
      min: 0,
      max: 2,
      step: 1,
      group: "Inspection",
    },
    { key: "spaceView", label: "Stars beyond the viewports", kind: "toggle", group: "Inspection" },
  ],
  presets: [
    {
      name: "Grievous’s command bridge",
      description: "The reference layout with all 35 fitted objects.",
      values: { lod: 0, spaceView: true },
    },
  ],
  async build(data, project = levelView) {
    const lod = data.lod ?? 0;
    if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid bridge level of detail");
    const { buildGrievousBridge } = await import("./index");
    const built = buildGrievousBridge(lod);
    const shell = built.meshes.find(
      (m) => m.part.startsWith("grievous.structure.") && m.indices.length > 0,
    );
    const owner = shell?.surfaces?.find((s) => s.indexCount >= 3)?.part ?? shell?.part;
    return project(
      {
        ...built,
        stage: interiorStage({
          width: 25.5,
          height: 5.5,
          depth: 20.375,
          camera: grievousCrossDeckCamera,
          sky: data.spaceView === false ? "none" : "stars",
          tint: 0xc7d4ca,
          accent: 0xd4e3fd,
          glow: 0.6,
        }),
        ...(owner
          ? {
              cameraLocations: cameraLocations.map((location) => ({
                ...location,
                owners: [owner],
              })),
            }
          : {}),
      },
      built,
    );
  },
};
