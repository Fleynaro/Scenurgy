import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import { sitePartAtFace, sitePose, defaultSiteStock } from "@scenurgy/settlement-pack";
import type {
  SiteBatch,
  SiteGeometry,
  SitePlan,
  SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import { inspectSurface, metricPosition } from "../inspection";
import type { PlayerInspection } from "../inspection";
import type { FlightPick } from "../flight";

/** @param batches - Uploaded draws and their measured face intervals. @param geometry - Stock owner bounds.
 * @param plan - Checked placement if the caller owns a committed site. @returns An on-demand picker that
 * marks the entire placed object, or the actual surface run for landscape with no entity owner. */
export function siteInspector(
  batches: ReadonlyMap<AbstractMesh, SiteBatch>,
  geometry: SiteGeometry,
  plan?: SitePlan,
  stock: SiteStockRegistry = defaultSiteStock,
  origin: () => readonly [number, number] = () => [0, 0],
) {
  const bounds = new Map(geometry.owners.map((owner) => [owner.id, owner.bounds]));
  const placements = new Map(plan?.placed.map((item) => [item.id, item]));
  const districts = new Map(plan?.districts?.map((plot) => [plot.item.id, plot]));
  for (const plot of districts.values()) placements.set(plot.item.id, plot.item);
  return (hit: PickingInfo): FlightPick<PlayerInspection> | null => {
    const batch = hit.pickedMesh && batches.get(hit.pickedMesh);
    const part = batch && sitePartAtFace(batch, hit.faceId);
    if (!hit.pickedPoint || !part) return null;
    const item = part.owner && placements.get(part.owner);
    const fields = [
      ...(part.owner ? [{ label: "Owner", value: part.owner }] : []),
      { label: "Part", value: part.part },
      { label: "Material", value: batch.material },
    ];
    if (item && plan) {
      // The pack stores survey-corner metres. Rendering, including the inspector's hit point,
      // is centred on the survey. Paired stock also carries a real subcell displacement.
      const pose = sitePose(item, plan.cellSize),
        half = (plan.size * plan.cellSize) / 2;
      const plot = districts.get(item.id);
      if (plot)
        fields.push({ label: "District", value: plot.zone }, { label: "Street", value: plot.port });
      // The road attachment stays cardinal even when the verified native
      // facade follows the street chord. Do not display the former as yaw.
      const normal = plot?.frontNormal;
      // The measured oblique body can sit nearer its entrance. Its survey
      // anchor is unchanged; report the actual body origin in metres.
      const shift = (plot?.advanceMm ?? 0) / 1000,
        advanceHeading = (item.turn * Math.PI) / 2;
      if (normal) fields.push({ label: "Landing", value: String(item.turn * 90) + "°" });
      const rotation = normal
        ? ((Math.atan2(normal[0], normal[1]) * 180) / Math.PI + 360) % 360
        : pose.turn * 90;
      const type = stock.form(item.form)?.type;
      if (type) fields.push({ label: "Type", value: type });
      fields.push(
        {
          label: "Placement",
          value: metricPosition([
            pose.x - half + shift * Math.sin(advanceHeading),
            item.y,
            pose.z - half + shift * Math.cos(advanceHeading),
          ]),
        },
        { label: "Cell", value: item.at.join(", ") },
        { label: "Rotation", value: String(Math.round(rotation * 100) / 100) + "°" },
      );
    }
    const [x, z] = origin();
    const point = hit.pickedPoint.clone();
    point.x += x;
    point.z += z;
    const ownerBounds = part.owner && bounds.get(part.owner);
    const local = ([a, b, c]: readonly [number, number, number]) => [a - x, b, c - z] as const;
    return {
      value: inspectSurface(point, (part.owner ?? "Landscape") + " · " + part.part, fields),
      ...(ownerBounds
        ? { bounds: { min: local(ownerBounds.min), max: local(ownerBounds.max) } }
        : { range: { firstIndex: part.firstFace * 3, indexCount: part.faceCount * 3 } }),
    };
  };
}
