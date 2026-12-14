import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { SitePlacement } from "../../site/model";
import type { SiteStock } from "../../semantics/site-stock";
import { buildSiteStock } from "./index";
import { inspectionFittings } from "./gallery-fittings";
import { siteGalleryModel } from "./gallery-model";
import { SiteMesh, Stock, stockSeed } from "./stream";

/** Materialize exactly one selected form in its own origin-centred frame. The footprint is the
 * same local metre reservation consumed by the production survey builder. */
export function previewStock(
  offer: SiteStock,
  width: number,
  depth: number,
  values: GalleryValues,
) {
  const scale = Number(values.scale) / 100;
  const item: SitePlacement = {
    id: offer.form,
    form: offer.form,
    width: 1,
    depth: 1,
    floors: Number(values.floors ?? 1),
    style: {
      period: Number(values.period ?? 0.18),
      richness: Number(values.richness ?? 0.45),
      hue: Number(values.hue ?? 24),
    },
    support: offer.water ? "water" : "land",
    entrance: offer.entrance,
    at: [0, 0],
    turn: 0,
    y: 0,
  };
  const mesh = new SiteMesh(values.detail === "far" ? "far" : "near");
  // Only these isolated Models cards install working replacements. Neither
  // a World survey nor a site-surface thumbnail acquires extra geometry.
  const fittings =
    item.form === "boat" || item.form === "tent" || item.form === "well" || item.form === "lamp"
      ? inspectionFittings(mesh, item.id)
      : undefined;
  buildSiteStock(
    fittings?.frame ?? new Stock(mesh, item.id, [0, 0, 0]),
    item,
    width * scale,
    depth * scale,
    stockSeed(item.id, Number(values.seed ?? 13)),
  );
  return (
    fittings?.finish() ??
    siteGalleryModel(mesh.finish({ size: 1, cellSize: 1, firstRow: 0, endRow: 1 }))
  );
}
