import type { VectorMap } from "@scenurgy/generation-pack";
import type { WindowRequest } from "../generation/gateway";
import { examples } from "../generation/examples";
import { visiblePages } from "../generation/window";

interface Terrain {
  name: string;
  summary: string;
  world: WindowRequest;
}

/** Two ordinary editable regions rather than a game-only height field.
 * Neither requests a road, junction, spawn point or collision proxy. */
function country(role: "forest" | "field"): VectorMap {
  return {
    version: 1,
    mode: "exterior",
    seed: role === "forest" ? 49812 : 372,
    context: { density: role === "forest" ? 0.61 : 0.18 },
    features: [
      {
        id: "Countryside",
        kind: "area",
        role,
        points: [
          { x: -520, z: -515 },
          { x: 640, z: -482 },
          { x: 628, z: 641 },
          { x: -505, z: 622 },
        ],
      },
    ],
  };
}

// Editor preview LOD can be Far for speed; it is not a driving preference.
const driveDefaultLod = 1;

function starter(map: VectorMap): WindowRequest {
  return { map, center: { x: 0, z: 0 }, radius: 1, lod: driveDefaultLod, hour: 15 };
}

/** @param editor - Handed-off validated exterior intent and the actual
 * editor page, never just the last item from the built-in examples.
 * @returns Choices with the incoming document first, when present. */
export function terrainOptions(editor?: WindowRequest): Terrain[] {
  const city = examples.find((e) => e.name === "Metropolis")?.map;
  if (!city) throw Error("City example is unavailable.");
  const choices: Terrain[] = [
    { name: "City", summary: "Metropolis · Streets and crossings", world: starter(city) },
    {
      name: "Forest",
      summary: "Off road · Weave between trees",
      world: starter(country("forest")),
    },
    {
      name: "Field",
      summary: "Off road · Open ground and slopes",
      world: starter(country("field")),
    },
  ];
  if (editor) {
    // Driving needs neighbour pages for the physics contact window, even
    // when the editor only previewed one. Never silently move a boundary map.
    visiblePages(editor.center, 1);
    choices.unshift({
      name: "Editor map",
      summary:
        "Seed " +
        String(editor.map.seed) +
        " · Page " +
        [editor.center.x, editor.center.z].join(", "),
      world: { ...editor, radius: 1, lod: driveDefaultLod },
    });
  }
  return choices;
}
