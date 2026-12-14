import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { PropModel, Controls } from "./contract";

/** The inexpensive installed construction remains responsible for the
 * physical description. The extra sampler is never called by an assembly. */
interface Inspectable extends PropModel {
  readonly inspect: (p: Controls, tier: GalleryGeometryQuality) => ReturnType<PropModel["design"]>;
}

/** @param model - Installed cut list; its original recipe and the assembly
 * renderer never receive this wrapper. @returns A Gallery projection with
 * one stable Near ceiling across *all* display tiers. The requested quality
 * reaches only build, not the physical or semantic preparation. No other LOD
 * incurs close-up cost; the SDK still verifies owner ranges and actual bytes. */
export function inspectionModel(model: Inspectable): PropModel {
  return {
    ...model,
    design(p) {
      const original = model.design(p);
      return {
        describe() {
          const construction = original.describe();
          return {
            ...construction,
            lods: construction.lods.map((lod) =>
              lod.level === 0 ? { ...lod, maxTriangles: 50_000, maxBytes: 50_000 * 78 } : lod,
            ),
          };
        },
        build(level, signal, quality) {
          if (level !== 0 || !quality) return original.build(level, signal);
          signal?.throwIfAborted();
          return model.inspect(p, quality).build(level, signal);
        },
      };
    },
  };
}
