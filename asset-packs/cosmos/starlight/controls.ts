import type { GalleryField, GalleryPreset, GalleryValues } from "@scenurgy/asset-sdk";

/**
 * Numeric dial descriptor, in editor order. Unit and help are presentation only;
 * all limits, increments and defaults below are in the numeric value's own units.
 */
export type Dial = readonly [
  group: string,
  label: string,
  min: number,
  max: number,
  step: number,
  initial: number,
  unit?: string | undefined,
  help?: string,
];
/** The builder and all its examples obtain their keys from one immutable schema. */
type Recipe<T extends Record<string, Dial>> = { readonly [K in keyof T]: number } & {
  /** Unsigned counter seed, never a mutable random cursor. */
  readonly seed: number;
  /** Only this representation is allocated. */
  readonly lod: "near" | "mid" | "far";
};

/**
 * @param dials - Named independent controls. Seeds and LOD are supplied here.
 * @returns The SDK editor schema, a complete preset factory and a typed boundary
 * for direct callers (e.g. a composition builder need not pass through the GUI).
 */
export function controls<T extends Record<string, Dial>>(dials: T) {
  const fields: GalleryField[] = [
    {
      key: "seed",
      kind: "range",
      label: "Seed",
      group: "Representation",
      min: 0,
      max: 0xffffffff,
      step: 1,
    },
    {
      key: "lod",
      kind: "select",
      label: "Detail",
      group: "Representation",
      options: [
        { value: "near", label: "Near · LOD 0" },
        { value: "mid", label: "Medium · LOD 1" },
        { value: "far", label: "Far · LOD 2" },
      ],
    },
  ];
  const defaults: Record<string, number | string> = { seed: 1729, lod: "near" };
  for (const [key, [group, label, min, max, step, initial, unit, help]] of Object.entries(dials)) {
    fields.push({
      key,
      group,
      kind: "range",
      label,
      min,
      max,
      step,
      ...(unit ? { unit } : {}),
      ...(help ? { help } : {}),
    });
    defaults[key] = initial;
  }
  /** @param v - Untrusted gallery values. @returns Whether the build can allocate safely. */
  function valid(v: GalleryValues): v is Recipe<T> {
    if (Object.keys(v).length !== fields.length) return false;
    return fields.every((field) => {
      if (!Object.hasOwn(v, field.key)) return false;
      const value = v[field.key];
      if (field.kind === "select") return field.options.some((o) => o.value === value);
      if (
        field.kind !== "range" ||
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value < field.min ||
        value > field.max
      )
        return false;
      // Match gallery admission: allow decimal step roundoff but not fractional counts.
      const index = (value - field.min) / field.step;
      return (
        Math.abs(index - Math.round(index)) <= 1e-5 &&
        (field.step < 1 || Number.isSafeInteger(value))
      );
    });
  }
  /** @param v - Editor, saved or composer inputs. @returns All checked dials without widening numeric keys. */
  function admit(v: GalleryValues): Recipe<T> {
    if (!valid(v))
      throw new RangeError(
        "Invalid stellar recipe: expected exactly the declared dials, in range and on step.",
      );
    return v;
  }
  /** @param name - Visible example. @param description - Scenario. @param patch - Deviations from defaults.
   * @returns A complete set of values that remains reproducible independently of the previous selection. */
  function preset(
    name: string,
    description: string,
    patch: Partial<Recipe<T>> = {},
  ): GalleryPreset {
    return { name, description, values: admit({ ...defaults, ...patch }) };
  }
  return { fields, admit, preset };
}
