import { galleryJson } from "./gallery-json";
import type { GalleryBuilder, GalleryValues } from "./gallery";

/** @param item - Installed control schema.
 * @param source - Untrusted JSON, local storage, or an edited draft.
 * @returns A complete, bounded set in schema order, suitable for comparing two drafts. */
export function checkedGalleryValues(
  item: Pick<GalleryBuilder, "fields">,
  source: unknown,
): GalleryValues {
  if (
    typeof source !== "object" ||
    !source ||
    Array.isArray(source) ||
    Object.keys(source).length !== item.fields.length
  )
    throw Error("Expected one value per parameter.");
  const values: Record<string, string | number | boolean> = {};
  for (const field of item.fields) {
    const key = field.key;
    if (!Object.hasOwn(source, key)) throw Error("Missing parameter " + field.label);
    const v: unknown = Reflect.get(source, key);
    if (
      field.kind === "select" &&
      typeof v === "string" &&
      field.options.some((o) => o.value === v)
    )
      values[key] = v;
    else if (field.kind === "toggle" && typeof v === "boolean") values[key] = v;
    else if (field.kind === "json") values[key] = galleryJson(v, field.maxBytes);
    else if (
      field.kind === "range" &&
      typeof v === "number" &&
      Number.isFinite(v) &&
      v >= field.min &&
      v <= field.max &&
      field.step > 0
    ) {
      const steps = (v - field.min) / field.step;
      if (Math.abs(steps - Math.round(steps)) > 1e-5)
        throw Error("Invalid step for " + field.label);
      values[key] = v;
    } else throw Error("Invalid value for " + field.label);
  }
  return values;
}
