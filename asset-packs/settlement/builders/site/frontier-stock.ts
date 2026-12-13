import { rigidOpening } from "./fabrication";
import { foundationCut } from "../../site/regions/page-seam";
import { splitStock } from "./split-stock";
import type { Cell } from "../../site/model";
import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { buildAngledStock } from "./oblique-front";
import { rigidVariant } from "./rigid-variant";
import {
  issuedStreetFronts,
  issuedUrbanBlocks,
  issuedBlockStreets,
  issuedDensePages,
  issuedPageSeams,
  issuedSideSeams,
  issuedUrbanSupport,
} from "../../site/regions/materialization";
import { buildSiteStock } from "./stock";
import {
  Stock,
  stockSeed,
  type SiteGeometry,
  type SiteMesh,
  type SiteMaterial,
  type SitePoint,
} from "./stream";

function pageOwners(field: SiteFrontier, cell: Cell) {
  const plots = field.growth?.plots(cell);
  if (plots && plots.length > 1 && !issuedDensePages(field))
    throw Error("Unlinked plural signed stock page");
  return plots;
}

/** @param mesh - Batch sink or an independent indexed-stream observer.
 * @param field - Authorized field with original stock linkage.
 * @param cell - Signed station block. Its owners are sorted by stable plot
 * identity and assigned by checked foundation coverage, never frustum or draw order. */
export function buildFrontierStock(
  mesh: Pick<SiteMesh, "face" | "detail">,
  field: SiteFrontier,
  cell: Cell,
): void {
  const { growth, plan } = field;
  const plots = pageOwners(field, cell);
  if (!growth || !plots) return;
  if (plan.blockStreets && !issuedBlockStreets(field)) throw Error("Unlinked compact exterior");
  // Signed city pages have a fixed, catalog-pinned native exterior LOD.
  // Keep the original observer and output buffers (including contact and
  // owner checks); only the requested stock tier changes. Terrain stays near.
  const exterior: Pick<SiteMesh, "face" | "detail"> = plan.blockStreets
    ? {
        detail: "far",
        face: (...args) => {
          mesh.face(...args);
        },
      }
    : mesh;
  const pitch = plan.cellSize;
  for (const { item, frontNormal, advanceMm, front } of plots) {
    // Subtract integer stations before applying the non-integral pitch. Neither
    // the renderer nor Havok should ever see a million-station absolute transform.
    const cut = foundationCut(item, issuedSideSeams(field));
    if (cut === false || (cut && !issuedPageSeams(field))) throw Error("Unlinked joint foundation");
    const split = cut
      ? splitStock(
          exterior,
          cut,
          cell,
          pitch,
          item,
          cut.side ? rigidOpening(growth.stock.form(item.form)) : undefined,
        )
      : undefined;
    const origin = cut?.home ?? cell;
    const frame = new Stock(
      split?.sink ?? exterior,
      item.id,
      [
        (item.at[0] - origin[0] * side + 0.5 - side / 2) * pitch,
        item.y,
        (item.at[1] - origin[1] * side + 0.5 - side / 2) * pitch,
      ],
      (item.turn * Math.PI) / 2,
    );
    if (frontNormal !== undefined) {
      const variant = rigidVariant(growth.stock, item, plan.seed);
      if (variant === undefined || !issuedStreetFronts(field)) throw Error("Unlinked metric front");
      buildAngledStock(
        frame,
        item,
        pitch,
        frontNormal,
        variant,
        growth.stock,
        advanceMm,
        issuedUrbanSupport(field, front),
      );
      split?.check();
      continue;
    }
    buildSiteStock(
      frame,
      item,
      item.width * pitch,
      item.depth * pitch,
      (plan.blockStreets && issuedUrbanBlocks(field)
        ? rigidVariant(growth.stock, item, plan.seed)
        : undefined) ?? stockSeed(item.id, plan.seed),
      growth.stock,
      true,
    );
    split?.check();
  }
}

/** @param field - Exact independently verified recipe and constructor set.
 * @param cell - Signed placement block. @param geometry - Reassembled response.
 * @returns True only for complete indexed structures with the right ownership.
 * Compare bounded streams of expected corners directly, not a second mesh,
 * a digest supplied by the worker, a count, or a box around a missing facade. */
export function verifyFrontierStock(
  field: SiteFrontier,
  cell: Cell,
  geometry: SiteGeometry,
): boolean {
  try {
    const plots = pageOwners(field, cell);
    if (!plots?.length)
      return (
        geometry.owners.length === 0 &&
        geometry.batches.every((b) => b.parts.every((p) => p.owner === null))
      );
    if (
      geometry.owners.length !== plots.length ||
      !geometry.owners.every((o, i) => o.id === plots[i]?.item.id)
    )
      return false;
    const extents = new Map(
      geometry.owners.map(({ id, bounds }) => [
        id,
        { bounds, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] },
      ]),
    );
    const streams = new Map<SiteMaterial, ReturnType<typeof corners>>();
    function* corners(batch: SiteGeometry["batches"][number]) {
      for (const range of batch.parts) {
        if (range.owner === null) continue;
        if (!extents.has(range.owner)) throw Error("foreign signed owner");
        for (let t = range.firstFace * 3; t < (range.firstFace + range.faceCount) * 3; t++)
          yield {
            index: Number(batch.indices[t]) * 3,
            owner: range.owner,
            part: range.part,
            batch,
          };
      }
    }
    for (const b of geometry.batches) {
      if (streams.has(b.material)) return false;
      streams.set(b.material, corners(b));
    }
    const match = (
      owner: string,
      material: SiteMaterial,
      label: string,
      p: SitePoint | undefined,
    ) => {
      const entry = streams.get(material)?.next().value;
      const extent = extents.get(owner);
      if (!p || !entry || entry.part !== label || entry.owner !== owner || !extent)
        throw Error("missing or foreign frontage surface");
      const { index, batch } = entry;
      for (const k of [0, 1, 2] as const) {
        if (Math.fround(p[k]) !== batch.positions[index + k])
          throw Error("changed frontage surface");
        extent.min[k] = Math.min(extent.min[k] ?? Infinity, p[k]);
        extent.max[k] = Math.max(extent.max[k] ?? -Infinity, p[k]);
      }
    };
    buildFrontierStock(
      {
        detail: geometry.detail,
        face(owner, part, material, _tint, points) {
          if (owner === null) throw Error("unowned frontage");
          for (let i = 2; i < points.length; i++) {
            match(owner, material, part, points[0]);
            match(owner, material, part, points[i - 1]);
            match(owner, material, part, points[i]);
          }
        },
      },
      field,
      cell,
    );
    for (const stream of streams.values()) if (!stream.next().done) return false;
    for (const { bounds, min, max } of extents.values())
      if (!min.every((v, i) => v === bounds.min[i]) || !max.every((v, i) => v === bounds.max[i]))
        return false;
    return true;
  } catch {
    return false;
  }
}
