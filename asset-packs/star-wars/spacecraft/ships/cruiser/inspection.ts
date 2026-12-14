import type { GalleryMesh, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { Plating } from "./mesh";
import { towerDrawing } from "./decks";
import { decodeArclightParameters } from "./parameters";
import { surfaceId, type Paint } from "./materials";

/** One material batch in first-use order, as in the Facets writer. */
interface Batch {
  /** Count only; actual indices are retained in the source mesh. */
  count: number;
  /** Exact transient owners with the original optical slots. */
  ranges: NonNullable<GalleryMesh["surfaces"]>[number][];
}

/** The drawing's two raised instruments are seated into the bridge lid.
 * Their mounting feet start BELOW the cap (137 vs. 138 in the drawing).
 * Treating the bottom of a foot as interior bridge skin would create a
 * fictitious clear space over the whole pedestal. Isolate these individual
 * assemblies in the inspection survey, retaining the original World IDs.
 * No second mesh: count only the few hundred faces of the tower drawing. */
class TowerSurvey extends Plating {
  /** Existing material batches in their original insertion order. */
  readonly batches = new Map<Paint, Batch>();
  /** @param part - Current group from the drawing, including its optical trim. */
  select(part: string) {
    this.owner = part;
  }
  /** @param paint - Drawing finish before LOD consolidation.
   * @param _normal - Unused, no vertex data is generated here.
   * @param _a - First point. @param _b - Second point.
   * @param _c - Third point. @param d - Optional final point of a quad. */
  override face(paint: Paint, _normal: Vec3, _a: Vec3, _b: Vec3, _c: Vec3, d?: Vec3) {
    const finish = this.finish(paint);
    const batch = this.batches.get(finish) ?? { count: 0, ranges: [] };
    const count = d ? 6 : 3;
    const last = batch.ranges.at(-1);
    if (last?.part === this.owner)
      batch.ranges[batch.ranges.length - 1] = { ...last, indexCount: last.indexCount + count };
    else
      batch.ranges.push({
        part: this.owner,
        firstIndex: batch.count,
        indexCount: count,
        slot: surfaceId(this.part, finish),
      });
    batch.count += count;
    this.batches.set(finish, batch);
  }
}

/** @param model - Validated source draws. @param values - Gallery controls.
 * @returns Identical buffers and draw prefix, with only the mast ranges split.
 * Do not match on appearance: lamps and windows can share a dark finish. */
export function surveyTower(model: GalleryModel, values: GalleryValues): GalleryModel {
  const { lod, ...rest } = { ...values };
  // The ship's seeded panel variation is outside this fixed tower drawing.
  delete rest.seed;
  const schedule = new TowerSurvey(
    "bridge",
    decodeArclightParameters(rest),
    lod === "far" ? 2 : lod === "mid" ? 1 : 0,
  );
  towerDrawing(schedule, (part) => {
    schedule.select(part);
  });
  const batches = schedule.batches.values();
  const meshes = model.meshes.map((m) => {
    if (m.part !== "bridge") return m;
    const batch = batches.next().value;
    if (!batch || batch.count !== m.indices.length || m.surfaces)
      throw Error("Arclight bridge survey disagrees with the built tower");
    return batch.ranges.some((r) => r.part !== "bridge") ? { ...m, surfaces: batch.ranges } : m;
  });
  if (!batches.next().done) throw Error("Incomplete Arclight tower drawing");
  return { ...model, meshes };
}
