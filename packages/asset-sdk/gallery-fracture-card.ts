import type { GalleryBuilder, GalleryModel, GalleryValues } from "./gallery";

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
      const { destructible, ...values } = input;
      // Older direct clients omitted this key. An explicit malformed
      // value is not a legacy draft and must not silently opt out.
      if (!Object.hasOwn(input, "destructible")) return builder.build(values);
      if (typeof destructible !== "boolean") throw Error("Invalid Destructible toggle");
      // The receiver matters: class-based providers validate against their
      // own fields and may read private state. Keep sync calls synchronous.
      if (!destructible) return builder.build(values);
      if (typeof project !== "function") return project.buildEnabled(values);
      const base = builder.build(values);
      const prepare = (model: GalleryModel) => project(model, values);
      return "then" in base ? base.then(prepare) : prepare(base);
    },
  };
}
