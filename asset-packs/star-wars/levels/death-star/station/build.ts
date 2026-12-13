import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { stationFinish, type StationFinish } from "../shared/finish";
import { planStationModule, type StationDetail, type StationKind, type StationEdits } from "./plan";
import { StationWriter } from "./writer";
import { shell, visibleStationPart } from "./lining";
import { shaft, stair, opticalSeats } from "./vertical";
import { dress } from "./fittings";
import { sealStation } from "./seal";
export { stationSymbols } from "./identity";
export {
  planStationModule,
  type StationKind,
  type StationPlan,
  type StationDetail,
  type StationEdits,
  type StationControls,
  stationKinds,
  stationFields,
} from "./plan";
export { verifyStation } from "./seal";

/** A cutaway is a range mask, not a hole in the physical model. Translate
 * only index offsets; the shared UVs, vertex arrays and full shell survive. */
export function stationSurvey(m: GalleryMesh): GalleryMesh | undefined {
  const retained = m.surfaces?.filter((s) => visibleStationPart(s.part));
  if (!retained?.length) return;
  if (retained.length === m.surfaces?.length) return m;
  const indices = new Uint16Array(retained.reduce((n, s) => n + s.indexCount, 0));
  let cursor = 0;
  const surfaces = retained.map((s) => {
    indices.set(m.indices.subarray(s.firstIndex, s.firstIndex + s.indexCount), cursor);
    const firstIndex = cursor;
    cursor += s.indexCount;
    return { ...s, firstIndex };
  });
  return { ...m, surfaces, indices };
}
/** @param kind - One module. @param lod - Requested visual detail.
 * @param edits - Exact dimensional and finishing requirements.
 * @param finish - Share one texture closure across the enclosing layout.
 * @returns A local, untransformed component. Parents append complete, not
 * the survey. Planning ports are in room orientation, never sweep orientation. */
export async function buildStationModule(
  kind: StationKind,
  lod: StationDetail = 0,
  edits: StationEdits = {},
  finish: StationFinish = stationFinish(lod),
) {
  const plan = planStationModule(kind, { ...edits, lod }),
    w = new StationWriter(lod, plan.c, finish);
  const complete = w.pour(() => {
    if (kind === "shaft") shaft(plan, w);
    else if (kind === "stair") stair(plan, w);
    else {
      shell(plan, w);
      dress(plan, w);
    }
  });
  const survey = plan.c.cutaway ? complete.flatMap((m) => stationSurvey(m) ?? []) : complete;
  const result = await sealStation(w, complete, plan.ports, opticalSeats(plan), survey);
  for (const a of [0, 1, 2] as const)
    if (
      result.construction.bounds.min[a] < plan.bounds.min[a] - 1e-4 ||
      result.construction.bounds.max[a] > plan.bounds.max[a] + 1e-4
    )
      throw RangeError("Station component crosses its envelope on axis " + String(a));
  return { ...result, plan };
}
