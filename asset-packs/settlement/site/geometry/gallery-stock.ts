import type { GalleryValues } from "@scenurgy/asset-sdk";
import type { SiteForm, SitePlacement } from "../model";
import { buildSiteStock } from "./index";
import { siteGalleryModel } from "./gallery-model";
import { SiteMesh, Stock, stockSeed } from "./stream";

/** Materialize exactly one selected form in its own origin-centred frame. The footprint is the
 * same local metre reservation consumed by the production survey builder. */
export function previewStock(form: SiteForm, width: number, depth: number, values: GalleryValues) {
  const scale = Number(values.scale) / 100;
  const item: SitePlacement = {
    id: form,
    form,
    width: 1,
    depth: 1,
    floors: Number(values.floors ?? 1),
    style: {
      period: Number(values.period ?? 0.18),
      richness: Number(values.richness ?? 0.45),
      hue: Number(values.hue ?? 24),
    },
    support: form === "boat" ? "water" : "land",
    entrance: true,
    at: [0, 0],
    turn: 0,
    y: 0,
  };
  const mesh = new SiteMesh(values.detail === "far" ? "far" : "near");
  buildSiteStock(
    new Stock(mesh, item.id, [0, 0, 0]),
    item,
    width * scale,
    depth * scale,
    stockSeed(item.id, Number(values.seed ?? 13)),
  );
  return siteGalleryModel(mesh.finish({ size: 1, cellSize: 1, firstRow: 0, endRow: 1 }));
}
