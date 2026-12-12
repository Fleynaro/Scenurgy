import type { Cell } from "../../site/model";
import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { buildSiteStock } from "./stock";
import {
  Stock,
  stockSeed,
  type SiteGeometry,
  type SiteMesh,
  type SiteMaterial,
  type SitePoint,
} from "./stream";

/** @param mesh - Batch sink or an independent indexed-stream observer.
 * @param field - Authorized field with original stock linkage.
 * @param cell - Signed station block. Its one exclusive owner is assigned by
 * the centre of the graded foundation, not by frustum or mesh overlap. */
export function buildFrontierStock(
  mesh: Pick<SiteMesh, "face" | "detail">,
  field: SiteFrontier,
  cell: Cell,
): void {
  const { growth, plan } = field;
  const item = growth?.at(cell)?.item;
  if (!growth || !item) return;
  const pitch = plan.cellSize;
  // Subtract integer stations before applying the non-integral pitch. Neither
  // the renderer nor Havok should ever see a million-station absolute transform.
  const frame = new Stock(
    mesh,
    item.id,
    [
      (item.at[0] - cell[0] * side + 0.5 - side / 2) * pitch,
      item.y,
      (item.at[1] - cell[1] * side + 0.5 - side / 2) * pitch,
    ],
    (item.turn * Math.PI) / 2,
  );
  buildSiteStock(
    frame,
    item,
    item.width * pitch,
    item.depth * pitch,
    stockSeed(item.id, plan.seed),
    growth.stock,
    true,
  );
}

/** @param field - Exact independently verified recipe and constructor set.
 * @param cell - Signed placement block. @param geometry - Reassembled response.
 * @returns True only for the complete indexed, correctly owned structure.
 * Compare a bounded stream of expected corners directly, not a second mesh,
 * a digest supplied by the worker, a count, or a box around a missing facade. */
export function verifyFrontierStock(
  field: SiteFrontier,
  cell: Cell,
  geometry: SiteGeometry,
): boolean {
  const item = field.growth?.at(cell)?.item;
  if (!item)
    return (
      geometry.owners.length === 0 &&
      geometry.batches.every((b) => b.parts.every((p) => p.owner === null))
    );
  const expected = geometry.owners[0];
  if (geometry.owners.length !== 1 || expected?.id !== item.id) return false;
  try {
    const streams = new Map<SiteMaterial, ReturnType<typeof corners>>();
    function* corners(batch: SiteGeometry["batches"][number]) {
      for (const range of batch.parts) {
        if (range.owner === null) continue;
        if (range.owner !== item?.id) throw Error("foreign signed owner");
        for (let t = range.firstFace * 3; t < (range.firstFace + range.faceCount) * 3; t++)
          yield { index: Number(batch.indices[t]) * 3, part: range.part, batch };
      }
    }
    for (const b of geometry.batches) {
      if (streams.has(b.material)) return false;
      streams.set(b.material, corners(b));
    }
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    const match = (material: SiteMaterial, label: string, p: SitePoint | undefined) => {
      const entry = streams.get(material)?.next().value;
      if (!p || !entry || entry.part !== label) throw Error("missing frontage surface");
      const { index, batch } = entry;
      for (const k of [0, 1, 2] as const) {
        if (Math.fround(p[k]) !== batch.positions[index + k])
          throw Error("changed frontage surface");
        min[k] = Math.min(min[k] ?? Infinity, p[k]);
        max[k] = Math.max(max[k] ?? -Infinity, p[k]);
      }
    };
    buildFrontierStock(
      {
        detail: geometry.detail,
        face(owner, part, material, _tint, points) {
          if (owner !== item.id) throw Error("foreign frontage");
          for (let i = 2; i < points.length; i++) {
            match(material, part, points[0]);
            match(material, part, points[i - 1]);
            match(material, part, points[i]);
          }
        },
      },
      field,
      cell,
    );
    for (const stream of streams.values()) if (!stream.next().done) return false;
    return (
      min.every((v, i) => v === expected.bounds.min[i]) &&
      max.every((v, i) => v === expected.bounds.max[i])
    );
  } catch {
    return false;
  }
}
