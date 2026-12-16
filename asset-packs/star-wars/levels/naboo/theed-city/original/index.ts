import {
  type GalleryBuilder,
  type GalleryGeometryQuality,
  type GalleryValues,
  type GalleryStage,
} from "@scenurgy/asset-sdk";
import { Mason } from "../kit";
import { architectureFinish } from "./surfaces";
import {
  originalDefaults,
  originalFields,
  resolveOriginal,
  type OriginalControls,
} from "./controls";
import { planOriginal } from "./site";
import { terminals } from "./dressing";
import { addressHall, westernRamps, westernTowers, returns } from "./architrave";
export { cheek, watchDrum, blindGate } from "./architrave";
import { landmarks } from "./landmarks";
import { install, climb, lay, raise } from "./courses";
import { plateSchedule } from "./plate-schedule";
import { wallSchedule } from "./wall-schedule";
import { pitchSchedule } from "./pitch-schedule";
import { detailSchedule } from "./detail-schedule";
export {
  originalDefaults,
  originalDomains,
  originalFields,
  resolveOriginal,
  type OriginalControls,
} from "./controls";
export { planOriginal } from "./site";
export { survey, thresholds, liftTable, glazedRows, smallerLights, datum } from "./survey";
export { facade, platform } from "./registers";
export { portal } from "./portal";
export { cupola, hipRoof, garden, landmarks } from "./landmarks";
export { soffit, pavilion } from "./vaults";
export { sentinel } from "./statuary";
export { lay, raise, climb, install } from "./courses";
export {
  districts,
  type District,
  type Plate,
  type Wall,
  type Pitch,
  type Feature,
} from "./schema";

/** The source-registered builder is not a randomly selected variant of the
 * smaller kit. The schedule and order are immutable across planting seeds. */
export async function buildOriginal(
  changes: Partial<OriginalControls> = {},
  quality: GalleryGeometryQuality = "standard",
) {
  const c = resolveOriginal(changes),
    plan = planOriginal(c),
    k = new Mason(plan, quality, c.floor);
  for (const d of plan.pieces) {
    k.begin(d);
    install(plateSchedule, d.id, "plate", (p, s, id) => lay(k, c, p, s, id));
    install(pitchSchedule, d.id, "pitch", (p, s, id) => climb(k, c, p, s, id));
    install(wallSchedule, d.id, "wall", (p, s, id) => raise(k, c, p, s, id));
    landmarks(k, c, d.id, detailSchedule);
    returns(k, c, d.id);
    if (d.id === "highHall") addressHall(k, c);
    if (d.id === "westGallery") westernRamps(k, c);
    if (d.id === "outerCourt") westernTowers(k, c);
  }
  k.beginSite();
  terminals(k, c);
  const surfaces = k.slots
    .filter(
      (s) =>
        s.substance === "star-wars:canal.material.water" &&
        s.appearance === "star-wars:canal.finish.pool",
    )
    .map((s) => s.part);
  if (surfaces.length) k.water.push({ surfaces, current: [0, 0.35] });
  return k.finish(architectureFinish(c));
}
async function build(v: GalleryValues, q: GalleryGeometryQuality) {
  const c = resolveOriginal(v as Partial<OriginalControls>);
  const result = await buildOriginal(c, q);
  const stage: GalleryStage = {
    profile: "landscape",
    sky: "day",
    floor: "none",
    elevation: 0.74,
    intensity: 1.13,
    atmosphere: { phase: c.phase, visibility: 910 },
  };
  return { ...result.model, stage };
}
export const originalCard: GalleryBuilder = {
  id: "theed-city",
  name: "Theed · MB2 street plan",
  category: "Levels",
  heavy: true,
  tags: ["Star Wars", "Theed", "Naboo", "mb2_theed", "registered", "levels"],
  description:
    "Measured terraces, galleries, lower basins and eastern hall. A procedural reconstruction on the original map axes.",
  fields: originalFields,
  geometryQuality: true,
  presets: [
    {
      name: "MB2 Theed · reference",
      description: "Full registered survey. Original bearings and changes of level.",
      values: originalDefaults,
    },
    {
      name: "Sunset, closed gates",
      description: "The same plan with the apertures at rest.",
      values: { ...originalDefaults, phase: 0.39, door: 0, light: 0.92 },
    },
  ],
  build: (v) => build(v, "standard"),
  buildGeometry: (v, g) => build(v, g.geometryQuality),
};
