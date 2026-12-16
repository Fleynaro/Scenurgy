import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { LoftStock } from "./loft";
import { cruises, type HullStyle } from "./profiles";
import { monCalHull, type Detail } from "./surface";
import { Shell } from "./shell";
import { stern } from "./stern";
import { inlet } from "./bay";

export type DrawingControls = {
  style: HullStyle;
  lengthMetres: number;
  width: number;
  field: boolean;
  geometryQuality?: GalleryGeometryQuality;
  relief?: number;
  occupancy?: number;
  seed?: number;
  rake?: number;
  reach?: number;
};

/** Visual construction for one immutable variant. A new indexed collector
 * is allocated per inspection; no pixel or mesh cache survives a rebuild. */
export class MonCalMetal {
  /** @param controls - Admitted normalized geometry/lighting controls.
   * @param level - Requested distance tier; independent of material quality. */
  constructor(
    private controls: DrawingControls,
    private level: Detail,
  ) {}
  /** @returns Native geometry grouped by actual stock and semantic owner. */
  skin() {
    const c = this.controls,
      lod = this.level;
    const stock = new LoftStock(c.lengthMetres, c.width);
    const p = cruises[c.style];
    const resolution = { eco: 0.7, standard: 1, high: 1.28, ultra: 1.56 }[
      c.geometryQuality ?? "standard"
    ];
    stock.add("main", "paint", monCalHull(p, lod, resolution > 1));
    new Shell(stock, lod, {
      resolution,
      seed: c.seed ?? 1983,
      relief: c.relief ?? 1,
      occupancy: c.occupancy ?? 0.74,
      rake: c.rake ?? 0,
    }).build();
    stern(stock, lod, resolution, c.reach ?? 0.78);
    inlet(stock, p, lod, c.field);
    return stock.finish();
  }
}
