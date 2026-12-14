import { levelView } from "../../shared/view";
import { interiorStage } from "../../shared/interior-stage";
import { checkedGalleryValues, type GalleryBuilder, type GalleryValues } from "@scenurgy/asset-sdk";
import { buildModule } from "@scenurgy/levels-pack";
import { buildNabooHangar } from "./hangar";
import { buildPowerHall } from "./power-core";
import { buildPalaceInterior } from "./interiors";
import { PalaceStoneAtlas } from "./interiors/kit/materials";
import { fixed, PalaceAssembly } from "./assembly";
import {
  palaceFields,
  palacePresets,
  type PalaceLink,
  type PalaceControls,
  type PalaceLod,
} from "./controls";
import { planTheedPalace } from "./plan";
import { closeMouth } from "./terminal";
import { proveJoints } from "./joints";
import { walkwayFinish } from "./finish";

export { palaceBudget } from "./assembly";
export { verifyTheedPalace } from "./verify";
export {
  admitPalace,
  palaceFields,
  palacePresets,
  palaceLinks,
  upperProcession,
  type PalaceLod,
  type PalaceLink,
  type PalaceControls,
} from "./controls";
export { planTheedPalace, type TheedPalacePlan } from "./plan";
export { closeMouth } from "./terminal";
export { terminalSymbols } from "./terminal-identity";

/** @param lod - Intended resident detail, defaulting to a mid-distance survey.
 * @param overrides - Sparse parameter edits, unchanged provider dimensions.
 * @param graph - Optional fully typed adjacency replacement.
 * @returns One solved, closed and traversable assembly. Corridor tessellation
 * only runs once a complete reversible placement has passed spatial checks. */
export async function buildTheedPalace(
  lod: PalaceLod = 1,
  overrides: Partial<PalaceControls> = {},
  graph?: readonly PalaceLink[],
) {
  const plan = planTheedPalace({ ...overrides, lod }, graph),
    { source, c } = plan;
  const assembly = new PalaceAssembly(),
    atlas = new PalaceStoneAtlas();
  // Build in solved order. The next provider starts after we have read its
  // predecessor's buffers and checked the shared draw and memory budgets.
  for (const { room, pose } of plan.placements) {
    const id = room.id;
    if (id === "hangar")
      assembly.append(id, pose, await buildNabooHangar(lod, source.hangar.c), room.bounds);
    else if (id === "core")
      assembly.append(id, pose, await buildPowerHall(lod, source.core.c), room.bounds);
    else {
      if (!Object.hasOwn(source.interiors, id)) throw RangeError("Undeclared chamber: " + id);
      const interior = source.interiors[id as keyof typeof source.interiors];
      assembly.append(id, pose, await buildPalaceInterior(lod, interior.c, atlas), room.bounds);
    }
  }
  const finish = walkwayFinish(plan, lod, atlas);
  for (const { run } of plan.runs) {
    const { mesh, contact, construction } = await buildModule(run, c.seed, lod);
    assembly.append("walk." + run.id, fixed, { meshes: mesh.map(finish), contact, construction });
  }
  for (const port of plan.terminals)
    assembly.append(
      "cap." + port.key,
      fixed,
      await closeMouth(port.socket, "door", lod, c.bronze, c.stone),
    );
  const result = assembly.finish(lod, c.cutaway);
  const { joins, flight } = proveJoints(plan, result.construction);
  return {
    ...result,
    plan,
    joins,
    flight,
    facts: {
      LOD: lod,
      "Connected rooms": plan.placements.length,
      Passages: plan.runs.length,
      "Closed outside exits": plan.terminals.length + 1,
      "Open outside exits": plan.ports.length - joins.length,
      Ships: source.hangar.fighters.length + Number(c.royal),
      "Intact mesh bytes": result.bytes,
      "Intact triangles": result.triangles,
      "Contact faces": result.contact.length / 9,
      "Fit attempts": plan.trials,
      Inspection: c.cutaway ? "Survey cutaway" : "Intact",
    },
  };
}

/** The heavy Models adapter returns only the chosen display projection.
 * Call the public builder for physical queries and assembly witnesses. */
export const theedPalaceGallery: GalleryBuilder = {
  id: "theed-palace",
  name: "Theed Royal Palace",
  category: "Levels",
  heavy: true,
  previewImage: new URL("./survey.jpg", import.meta.url).href,
  description:
    "Connect six reusable Theed chambers with curved galleries, stair landings, sealed exits and berthed ships.",
  tags: [
    "Star Wars",
    "Naboo",
    "Theed",
    "Palace",
    "Levels",
    "interior",
    "hangar",
    "throne",
    "power core",
  ],
  fields: palaceFields,
  presets: palacePresets,
  async build(values: GalleryValues, project = levelView) {
    const c = checkedGalleryValues(this, values) as PalaceControls;
    const source = await buildTheedPalace(c.lod as PalaceLod, c);
    const { meshes, facts, plan } = source;
    // Anchor the walk-in camera and illumination to the foyer, not to the
    // centroid of the graph. Its centre may be outside all six buildings.
    const { width, height, depth } = plan.source.interiors.foyer.c;
    return project(
      {
        meshes,
        facts,
        stage: interiorStage({
          width,
          height,
          depth,
          heading: (-c.heading * Math.PI) / 180,
          sky: "day",
          tint: c.lamp,
          glow: c.lights ? 1 : 0,
          cutaway: c.cutaway,
        }),
      },
      source,
    );
  },
};
