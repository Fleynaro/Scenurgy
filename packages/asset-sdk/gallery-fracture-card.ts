import type {
  GalleryBuilder,
  GalleryBuildContext,
  GalleryTextureQuality,
  GalleryModel,
  GalleryValues,
} from "./gallery";

type Projection =
  | ((model: GalleryModel, values: GalleryValues) => GalleryModel | Promise<GalleryModel>)
  | { readonly buildEnabled: (values: GalleryValues) => GalleryModel | Promise<GalleryModel> };

/**
 * @param builder - An existing rigid Models card. Decorate at the Gallery
 * boundary, never a signed construction provider or a World manifest.
 * @param project - Pack-owned projection of actual built surfaces. Receives
 * the original values (not the editor-only switch). Preserve the dry draw
 * prefix, including its order, buffers and materials, for the flight viewer.
 * Use the buildEnabled overload when the construction pass must retain
 * private structural data. That pass replaces, not repeats, the dry build.
 * @returns A card with a validated opt-in control and additive save migration.
 * Normal inspection never evaluates the projection or allocates its metadata.
 */
export function withGalleryFracture(builder: GalleryBuilder, project: Projection): GalleryBuilder {
  const { fields, presets, previousSettings = [] } = builder;
  if (fields.some(({ key }) => key === "destructible"))
    throw Error("Gallery card already declares destructible");
  const off = { destructible: false };
  const toggle = {
    kind: "toggle",
    key: "destructible",
    label: "Destructible",
    help: "Prepare this model for the flight sandbox. Leave off for ordinary inspection.",
    group: "Simulation",
  } as const;
  // Resolve the requested mesh before fracture. A callback must see those
  // exact buffers: a second build at default quality can change every range.
  const projectBuild = (input: GalleryValues, build: GalleryBuilder["build"], custom = false) => {
    const { destructible, ...values } = input;
    if (!Object.hasOwn(input, "destructible")) return build(values);
    if (typeof destructible !== "boolean") throw Error("Invalid Destructible toggle");
    if (!destructible) return build(values);
    if (typeof project !== "function") {
      // Private-data passes currently only know their original build. Fail
      // closed rather than silently pairing a different prefix with damage.
      if (custom) throw Error("Private fracture projection cannot override inspection geometry");
      return project.buildEnabled(values);
    }
    const base = build(values);
    const prepare = (model: GalleryModel) => project(model, values);
    return "then" in base ? base.then(prepare) : prepare(base);
  };
  const dry = builder.build.bind(builder);
  const geometry = builder.buildGeometry?.bind(builder);
  const inspect = builder.buildInspection?.bind(builder);
  return {
    ...builder,
    fields: [...fields, toggle],
    // Settings files are validated against their original schema *before*
    // applying additions. Do not silently reset older geometry controls.
    previousSettings: [
      ...previousSettings.flatMap(({ alsoDestructible, ...schema }) => [
        { ...schema, additions: { ...schema.additions, ...off } },
        ...(alsoDestructible ? [{ ...schema, fields: [...schema.fields, toggle] }] : []),
      ]),
      ...(fields.length ? [{ fields, additions: off }] : []),
    ],
    presets: presets.map((p) => ({ ...p, values: { ...p.values, ...off } })),
    build(input) {
      return projectBuild(input, dry);
    },
    ...(geometry
      ? {
          buildGeometry(input: GalleryValues, context: GalleryBuildContext) {
            return projectBuild(input, (values) => geometry(values, context), true);
          },
        }
      : {}),
    ...(inspect
      ? {
          buildInspection(
            input: GalleryValues,
            quality: GalleryTextureQuality,
            context?: GalleryBuildContext,
          ) {
            return projectBuild(
              input,
              (values) =>
                context === undefined
                  ? inspect(values, quality)
                  : inspect(values, quality, context),
              true,
            );
          },
        }
      : {}),
  };
}
