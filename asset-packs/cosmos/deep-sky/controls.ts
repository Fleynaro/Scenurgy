import type { GalleryField, GalleryPreset } from "@scenurgy/asset-sdk";

/**
 * @param label - Inspector caption.
 * @param group - Inspector section.
 * @param value - Reproducible default, also used by the first example.
 * @param min - Inclusive lower endpoint, zero for a normalized weight.
 * @param max - Inclusive upper endpoint, one for a normalized weight.
 * @param step - Editor quantum, one hundredth by default.
 * @param unit - Physical unit where applicable; weights are dimensionless.
 * @param help - Optional distinction between measured and artistic controls.
 * @returns A bounded numeric control without a duplicated hand-written key.
 */
export function dial(
  label: string,
  group: string,
  value: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit?: string,
  help?: string,
) {
  return {
    value,
    field: {
      kind: "range" as const,
      label,
      group,
      min,
      max,
      step,
      ...(unit ? { unit } : {}),
      ...(help ? { help } : {}),
    },
  };
}

/** @param label - Name of this spectral tint. @param value - Packed sRGB8 default.
 * @returns A native colour picker, not a floating point approximation to an RGB code.
 */
export function tint(label: string, value: number) {
  const { field } = dial(label, "Palette", value, 0, 0xffffff, 1);
  return { value, field: { ...field, display: "color" as const } };
}

/**
 * @param label - Inspector caption. @param value - Default key, required to belong to options.
 * @param options - Stable value-to-display-name mapping. @returns A closed option set.
 */
export function menu<const T extends Record<string, string>>(
  label: string,
  value: keyof T & string,
  options: T,
) {
  return {
    value,
    field: {
      kind: "select" as const,
      label,
      group: "Structure",
      options: Object.entries(options).map(([value, label]) => ({ value, label })),
    },
  };
}

/** A pack-local pairing of public SDK fields and their authored first-preset values. */
type Schema = Readonly<Record<string, ReturnType<typeof dial | typeof menu>>>;
/** Admitted parameters retain the closed morphology and LOD unions, rather than arbitrary strings. */
export type Values<S extends Schema> = { readonly [K in keyof S]: S[K]["value"] };

/** @param schema - Trusted, immutable field declarations. @returns Editor descriptors and
 * a direct-call boundary with the same step contract as the inspector. In particular a
 * composer cannot use a fractional count, NaN or an unknown morphology to size an allocation.
 */
export function controls<S extends Schema>(schema: S) {
  const entries = Object.entries(schema);
  const fields: GalleryField[] = entries.map(([key, { field }]) => ({ key, ...field }));
  const defaults = Object.fromEntries(entries.map(([key, { value }]) => [key, value]));

  /** @param input - Serialized, complete editor draft. @returns Only validated primitive copies. */
  function read(input: unknown): Values<S> {
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).length !== fields.length
    )
      throw new RangeError("Expected one value per deep-sky control");
    const result: Record<string, string | number> = {};
    for (const field of fields) {
      const v: unknown = Object.hasOwn(input, field.key)
        ? Reflect.get(input, field.key)
        : undefined;
      if (
        field.kind === "select" &&
        typeof v === "string" &&
        field.options.some((o) => o.value === v)
      ) {
        result[field.key] = v;
      } else if (
        field.kind === "range" &&
        typeof v === "number" &&
        Number.isFinite(v) &&
        v >= field.min &&
        v <= field.max
      ) {
        // Match the editor's decimal tolerance, but never round a population or seed.
        const steps = (v - field.min) / field.step;
        if (
          Math.abs(steps - Math.round(steps)) > 1e-5 ||
          (Number.isInteger(field.step) && !Number.isInteger(v))
        )
          throw new RangeError("Invalid step: " + field.key);
        result[field.key] = v;
      } else throw new RangeError("Invalid deep-sky control: " + field.key);
    }
    // Object.entries erased literal keys; the complete loop above restores the schema invariant.
    return result as Values<S>;
  }

  /** @param name - Example caption. @param description - Distinguishing visual characteristics.
   * @param overrides - Sparse authored changes. @returns An independent, fully populated preset.
   */
  function preset(
    name: string,
    description: string,
    overrides: Partial<Values<S>> = {},
  ): GalleryPreset {
    return { name, description, values: read({ ...defaults, ...overrides }) };
  }
  return { fields, preset, read };
}

/** Shared addressing and orientation conventions. The pool size is a display sampling
 * budget, deliberately not a claimed census of real stars or particles. */
export const viewing = {
  seed: dial("Seed", "Sampling", 2707, 0, 0xffffffff, 1),
  lod: menu("Level of detail", "near", { near: "Near", mid: "Medium", far: "Far" }),
  samples: dial(
    "Population samples",
    "Sampling",
    11200,
    1200,
    16000,
    100,
    undefined,
    "Near-level tracers, not individual catalogued stars.",
  ),
  inclinationDeg: dial("Tilt about X", "Orientation", 28, -180, 180, 1, "°"),
  nodeDeg: dial("Ascending node", "Orientation", 42, -180, 180, 1, "°"),
  spinDeg: dial("Major-axis rotation", "Orientation", 0, -180, 180, 1, "°"),
  exposure: dial("Exposure", "Photometry", 1, 0.1, 3, 0.01, "×"),
};

/** Public editor choices map to the cosmos kernels' exact prefix budgets. */
export const levels = { near: 0, mid: 1, far: 2 } as const;
