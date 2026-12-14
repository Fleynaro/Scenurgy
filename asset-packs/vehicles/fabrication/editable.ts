import type { Family } from "./fracture-stock";
import {
  withGalleryFracture,
  type GalleryBuilder,
  type GalleryValues,
  type GalleryBuildContext,
} from "@scenurgy/asset-sdk";
/** @param family - The builder owns its circuit and maximum ratings.
 * @param card - Exact installed projection, including geometric tier.
 * @returns Live controls for existing emitters only. Resolve before damage
 * assigns secondary surface addresses; do not touch signed World recipes. */
function illuminated(family: Family, card: GalleryBuilder): GalleryBuilder {
  // Navigation fixtures already have surveyed practicals from the vessel.
  if (family === "ships") return card;
  const buildGeometry = async (values: GalleryValues, context: GalleryBuildContext) => {
    const [model, { vehicleLighting }] = await Promise.all([
      card.buildGeometry ? card.buildGeometry(values, context) : card.build(values),
      import("./lighting"),
    ]);
    return vehicleLighting(family, model, values);
  };
  return {
    ...card,
    build: (values) => buildGeometry(values, { geometryQuality: "standard" }),
    buildGeometry,
  };
}

/** @param family - Physical stock and attachment vocabulary. @param entries -
 * Existing inspector cards. @returns An opt-in worker projection; no fracture
 * module or profile table is loaded to browse ordinary vehicles. */
export function editable(family: Family, entries: readonly GalleryBuilder[]) {
  return entries.map((card) =>
    withGalleryFracture(illuminated(family, card), async (model, values) =>
      (await import("./fracture")).vehicleDamage(family, model, values),
    ),
  );
}

export { vehicleCard } from "./card";
