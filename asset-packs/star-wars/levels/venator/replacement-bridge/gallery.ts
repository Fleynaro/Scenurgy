import type { GalleryBuilder } from "@scenurgy/asset-sdk";
import { interiorStage } from "../../shared/interior-stage";
import { levelView } from "../../shared/view";
import { survey } from "../bridge/stock";
import { bridgeFrames, replacementLocations } from "./cameras";
import { replacementDefaults, replacementFields } from "./contract";

/** Standalone review only. The ship keeps its existing install and all old presets.
 * Loading the catalogue never constructs the room or loads reference geometry. */
export const replacementBridgeCard: GalleryBuilder = {
  id: "venator-replacement-bridge",
  name: "Venator: Surveyed Command Bridge",
  category: "Levels",
  tags: ["Star Wars", "Venator", "Republic", "Bridge", "Interior", "Command deck"],
  description:
    "A measured, hand-rebuilt standalone bridge with recessed operator pits, angled glazing, aft holotable and transverse bulkheads.",
  heavy: true,
  previewImage: new URL("./review-forward.jpg", import.meta.url).href,
  fields: replacementFields,
  presets: [
    {
      name: "Command watch",
      description: "Surveyed room, closed roof, from the command walkway.",
      values: replacementDefaults,
    },
    {
      name: "Open-roof survey",
      description: "Inspect both compartments and the pits without exterior obstructions.",
      values: { ...replacementDefaults, cutaway: true },
    },
    {
      name: "Cool night watch",
      description:
        "The complete reference layout, with cooler practical lights and less-worn metals.",
      values: {
        ...replacementDefaults,
        lampTint: 0xc6dfff,
        screenTint: 0x9fe5dc,
        glow: 0.75,
        roughness: 0.46,
        wear: 0.15,
      },
    },
  ],
  async build(edits, project = levelView) {
    const { buildVenatorReplacementBridge } = await import("./index");
    const room = await buildVenatorReplacementBridge(edits);
    const { cutaway, stars } = room.settings;
    const meshes = cutaway ? survey(room.meshes, /^bridge\.decks\.overhead(?:\.|$)/u) : room.meshes;
    const locations = replacementLocations(meshes, cutaway);
    const stage = interiorStage({
      width: 15.5,
      height: 4.65,
      depth: 23.66,
      center: [0, 0, 5.8],
      tint: 0xfff0d7,
      accent: 0xb5cbdc,
      glow: 0.9,
      intensity: 1,
      cutaway,
      sky: cutaway || !stars ? "none" : "stars",
      camera: cutaway ? bridgeFrames["overhead-section"] : bridgeFrames["forward-glazing"],
    });
    return project(
      {
        meshes,
        stage,
        cameraLocations: locations,
        facts: {
          ...room.facts,
          Location: "Standalone review; not installed",
          "Visible triangles": meshes.reduce((n, m) => n + m.indices.length / 3, 0),
        },
      },
      room,
    );
  },
};
