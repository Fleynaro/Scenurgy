import type { EquipmentBody } from "./equipment/contract";
import type {
  GalleryBuilder,
  GalleryBuildContext,
  GalleryModel,
  GalleryStage,
  GalleryTextureQuality,
  GalleryValues,
} from "./gallery";

/** A trusted, worker-local projection; only its data result crosses to the viewer. */
type StageHint =
  | GalleryStage
  | ((values: GalleryValues, model: GalleryModel) => GalleryStage | undefined);

/**
 * @param cards - An installed family of Models cards; never a World manifest.
 * @param hint - One shared stage or a function of the actual admitted build.
 * @returns Cards with their original controls and callbacks, adding a default
 * presentation only when the provider has not already specified one. Apply
 * this at the Gallery entry point, not inside production geometry generators.
 */
export function stagedGallery(
  cards: readonly GalleryBuilder[],
  hint: StageHint,
): readonly GalleryBuilder[] {
  // A missing stage is a valid choice, e.g. a composer with its own star sky.
  // Copy only the tiny envelope: mesh, UV, skin and material storage must keep
  // identical references for transfer deduplication and part inspection.
  const present = <T extends GalleryModel>(values: GalleryValues, model: T): T => {
    if (model.stage) return model;
    const stage = typeof hint === "function" ? hint(values, model) : hint;
    return stage ? { ...model, stage } : model;
  };

  return cards.map((card) => {
    // Keep the receiver: class providers can use private source registries.
    // Do not turn a synchronous builder into an async one or start a build
    // while merely enumerating cards. This also works with frozen providers.
    const equipment = card.equipmentBody?.bind(card);
    const geometry = card.buildGeometry?.bind(card);
    const inspect = card.buildInspection?.bind(card);
    return {
      ...card,
      ...(geometry
        ? {
            buildGeometry(values: GalleryValues, context: GalleryBuildContext) {
              const result = geometry(values, context);
              return "then" in result
                ? result.then((model) => present(values, model))
                : present(values, result);
            },
          }
        : {}),
      ...(inspect
        ? {
            buildInspection(
              values: GalleryValues,
              quality: GalleryTextureQuality,
              context?: GalleryBuildContext,
            ) {
              const result =
                context === undefined
                  ? inspect(values, quality)
                  : inspect(values, quality, context);
              return "then" in result
                ? result.then((model) => present(values, model))
                : present(values, result);
            },
          }
        : {}),
      build(values: GalleryValues) {
        const result = card.build(values);
        return "then" in result
          ? result.then((model) => present(values, model))
          : present(values, result);
      },
      // The ordinary outfit composer carries the wearer's model envelope.
      // A wardrobe card and its bare body should use the same environment.
      ...(equipment
        ? {
            equipmentBody(values: GalleryValues) {
              const dress = (body: EquipmentBody) => {
                const model = present(values, body.model);
                return model === body.model ? body : { ...body, model };
              };
              const result = equipment(values);
              return "then" in result ? result.then(dress) : dress(result);
            },
          }
        : {}),
    };
  });
}
