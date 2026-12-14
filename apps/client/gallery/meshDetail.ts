import type { GalleryField } from "@scenurgy/asset-sdk";

interface LodChoice {
  /** The exact installed option ID or integer detail value, not its caption. */
  readonly value: string | number;
  readonly label: string;
}

/** @param fields - The model's installed worker schema.
 * @returns Its discrete geometry choices in provider order, if available.
 * The traditional "lod" name is supported without migrating old recipes.
 * Other controls must explicitly opt in; a finish or construction-density
 * slider cannot become an LOD control just because its name says "detail". */
export function meshDetail(fields: readonly GalleryField[]) {
  const declared = fields.filter((field) => field.geometryLod);
  if (declared.length > 1) return undefined;
  const field = declared[0] ?? fields.find((candidate) => candidate.key === "lod");
  if (!field) return undefined;
  let options: readonly LodChoice[];
  if (field.kind === "select") options = field.options;
  else if (field.kind === "range") {
    const { min, max, step } = field;
    // The legacy numeric contracts use integer, equally spaced level IDs.
    // Do not expand an arbitrary range into a potentially huge DOM select.
    if (
      ![min, max, step].every(Number.isSafeInteger) ||
      step <= 0 ||
      max < min ||
      field.display
    )
      return undefined;
    const count = Math.floor((max - min) / step) + 1;
    if (count > 64) return undefined;
    options = Array.from({ length: count }, (_, i) => {
      const value = min + i * step;
      return { value, label: String(value) };
    });
  } else return undefined;
  if (new Set(options.map(({ value }) => value)).size !== options.length || options.length < 2)
    return undefined;
  return { field, options };
}
