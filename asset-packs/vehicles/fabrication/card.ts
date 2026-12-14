import type {
  GalleryBuildContext,
  GalleryBuilder,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";

type CurveCard = Omit<GalleryBuilder, "build" | "buildGeometry"> & {
  buildGeometry(values: GalleryValues, context: GalleryBuildContext): Promise<GalleryModel>;
};

const label = { eco: "Eco", standard: "Standard", high: "High", ultra: "Ultra" } as const;

/** @param source - A vehicle that varies its own continuous sections.
 * @returns Deterministic Standard for callers without a graphics context.
 * Report what the mesh writer could use at this distance, not just the
 * requested desktop tier. A consist may override distance on individual cars;
 * use the measured counts after batching rather than the base selector. */
export function vehicleCard(source: CurveCard): GalleryBuilder {
  const buildGeometry = async (values: GalleryValues, context: GalleryBuildContext) => {
    const model = await source.buildGeometry(values, context);
    const f = model.facts;
    const tier = label[context.geometryQuality];
    const geometry =
      f?.LOD === 2 || (f?.Cars !== undefined && f.Far === f.Cars)
        ? "Shared · Far"
        : f?.LOD === 1 || (f?.Mid !== undefined && f.Mid === f.Cars)
          ? tier + " · Mid cap"
          : f?.Cars !== undefined && f.Near !== f.Cars
            ? tier + " · per car"
            : tier;
    return { ...model, facts: { ...f, Geometry: geometry } };
  };
  return {
    ...source,
    build: (values) => buildGeometry(values, { geometryQuality: "standard" }),
    buildGeometry,
  };
}
