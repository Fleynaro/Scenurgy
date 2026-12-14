import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryField } from "@scenurgy/asset-sdk";

/** @param group - Gallery accordion, not a parameter interpreted by a builder.
 * @returns A finite editor domain. Ratios use 0.01 pitch unless specified. */
export const axes =
  (group: string) =>
  (label: string, initial: number, min = 0, max = 1, step = 0.01, unit = "") =>
    ({ kind: "range", group, label, initial, min, max, step, unit }) as const;

/** Stock controls are low-level pins; no persistent era, name or species. */
export const form = axes("01 · Envelope"),
  structure = axes("02 · Structure"),
  detail = axes("03 · Fine form"),
  weather = axes("04 · Condition"),
  pigment = axes("05 · Pigment & finish");

/** @param label - Region. @param initial - Packed sRGB8 swatch. */
export const colour = (label: string, initial: number) =>
  ({
    ...pigment(label, initial, 0, 0xffffff, 1),
    display: "color",
  }) as const;

export const seed = form("Growth seed", 341, 1, 999999, 1);
export const finish = {
  roughness: pigment("Surface roughness", 0.82, 0.12, 1),
  variance: pigment("Local colour variation", 0.36),
};

type Axis = ReturnType<typeof form> | ReturnType<typeof colour>;
/** Single authority for schema, editable examples and sparse pins. */
export type Controls = Readonly<Record<string, Axis>> & {
  readonly seed: Axis;
  readonly roughness: Axis;
};
/** Key-preserving readonly numeric recipe derived from the actual schema. */
export type Shape<C extends Controls> = { readonly [K in keyof C]: number };

/** @param controls - Trusted fixed schema. @returns A checked sparse resolver
 * plus interpolation for authoring new growth habits. Exact final pins never
 * get clamped. Only a numeric interpolation is snapped to the editor pitch. */
export function editor<C extends Controls>(controls: C) {
  const axes = Object.entries(controls);
  const defaults = Object.fromEntries(axes.map(([k, d]) => [k, d.initial]));
  const fields: readonly GalleryField[] = axes.map(([key, { initial, ...axis }]) => ({
    key,
    ...axis,
    help: "Default: " + String(initial),
  }));
  /** @param pins - Arbitrary subset of numeric fields. @returns Complete immutable pins. */
  function shape(pins: Partial<Shape<C>> = {}): Shape<C> {
    // All local fields are numeric ranges. The SDK rejects extra keys,
    // NaN, off-step counts, string colours and partial unknown schemas.
    return Object.freeze(checkedGalleryValues({ fields }, { ...defaults, ...pins })) as Shape<C>;
  }
  /** @param left - Source shape. @param right - Destination shape.
   * @param weight - Contribution of right. @param pins - Exact last overrides. */
  function blend(left: Shape<C>, right: Shape<C>, weight: number, pins: Partial<Shape<C>> = {}) {
    if (!(Number.isFinite(weight) && weight >= 0 && weight <= 1))
      throw Error("Invalid blend weight");
    const a = shape(left),
      b = shape(right);
    const mix = (x: number, y: number) => x * (1 - weight) + y * weight;
    const entries = axes.map(([key, d]): [string, number] => {
      const x = Number(a[key]),
        y = Number(b[key]);
      // A seed indexes a stochastic process; averaging it is not morphing.
      if (key === "seed") return [key, weight < 0.5 ? x : y];
      // Do not interpolate packed RGB integers: carries leak between channels.
      if ("display" in d)
        return [
          key,
          [16, 8, 0].reduce(
            (acc, shift) =>
              acc | (Math.round(mix((x >> shift) & 255, (y >> shift) & 255)) << shift),
            0,
          ),
        ];
      return [key, Number((d.min + d.step * Math.round((mix(x, y) - d.min) / d.step)).toFixed(6))];
    });
    return shape({ ...Object.fromEntries(entries), ...pins });
  }
  return { shape, fields, blend };
}
