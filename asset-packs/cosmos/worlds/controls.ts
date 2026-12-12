import type { GalleryField, GalleryPreset, GalleryValues } from "@scenurgy/asset-sdk";
import { escapeVelocityMS, surfaceGravityMS2 } from "../physics";

/** A field factory keeps the key in only one place: its owning schema.
 * The same descriptor drives editor discovery, presets and admission. */
interface Cell<T extends number | string> {
  /** Value used to complete a recipe, not a fallback for malformed input. */
  readonly initial: T;
  /** @param key - Stable member name. @returns Public serializable SDK descriptor. */
  readonly field: (key: string) => GalleryField;
}
type Schema = Readonly<Record<string, Cell<number | string>>>;
/** Compiles a schema to the actual primitive types accepted by this builder. */
export type Settings<S extends Schema> = { readonly [K in keyof S]: S[K]["initial"] };

/** @param group - Editor panel. @param label - What changes. @param initial - Recipe baseline.
 * @param min - Inclusive lower bound. @param max - Inclusive upper bound. @param step - Quantization from min.
 * @param unit - Display units only. @returns Bounded numeric control, defaulting to normalized hundredths. */
export function dial(
  group: string,
  label: string,
  initial: number,
  min = 0,
  max = 1,
  step = 0.01,
  unit = "",
): Cell<number> {
  return {
    initial,
    field: (key) => ({
      key,
      group,
      label,
      kind: "range",
      min,
      max,
      step,
      ...(unit ? { unit } : {}),
    }),
  };
}
/** @param group - Panel. @param label - Pigment role. @param initial - Packed sRGB8. @returns A native colour picker. */
export function paint(group: string, label: string, initial: number): Cell<number> {
  return {
    initial,
    field: (key) => ({
      key,
      group,
      label,
      kind: "range",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
    }),
  };
}
/** @param group - Panel. @param label - Purpose. @param initial - Default ID. @param names - ID to caption.
 * @returns A discrete control whose serializable ID survives localization. */
export function choice<const T extends string>(
  group: string,
  label: string,
  initial: NoInfer<T>,
  names: Record<T, string>,
): Cell<T> {
  return {
    initial,
    field: (key) => ({
      key,
      group,
      label,
      kind: "select",
      options: Object.keys(names).map((value) => ({ value, label: names[value as T] })),
    }),
  };
}
/** @param schema - Typed recipe fields. @returns Public descriptors, admission and a recipe compiler.
 * Reject rather than clamp: a malicious count or invalid ID must never reach a buffer allocation. */
export function controls<S extends Schema>(schema: S) {
  const fields = Object.entries(schema).map(([key, cell]) => cell.field(key));
  const defaults: GalleryValues = Object.fromEntries(
    Object.entries(schema).map(([key, cell]) => [key, cell.initial]),
  );
  /** @param values - A complete (possibly deserialized) snapshot. @returns Checked input, with no ambient state. */
  function read(values: GalleryValues): Settings<S> {
    if (Object.keys(values).length !== fields.length)
      throw new RangeError("Cosmos: incomplete or unknown controls");
    for (const f of fields) {
      const value = values[f.key];
      if (!Object.hasOwn(values, f.key)) throw new RangeError("Cosmos: missing " + f.key);
      if (f.kind === "select" && f.options.some((o) => o.value === value)) continue;
      if (
        f.kind === "range" &&
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= f.min &&
        value <= f.max
      ) {
        const ticks = (value - f.min) / f.step;
        // Same round-off allowance as editor admission, in slider ticks, not metres.
        if (Math.abs(ticks - Math.round(ticks)) <= 1e-5) continue;
      }
      throw new RangeError("Cosmos: invalid " + f.key);
    }
    return values as Settings<S>;
  }
  /** @param name - Picker caption. @param description - Intended visual. @param change - Overrides.
   * @returns Complete data, so loading a preset cannot leak choices from its predecessor. */
  function example(
    name: string,
    description: string,
    change: Partial<Settings<S>> = {},
  ): GalleryPreset {
    const values = { ...defaults, ...change };
    read(values);
    return { name, description, values };
  }
  return { read, fields, example };
}

/** @param radiusM - Mean reference radius (SI). @param density - Mean bulk density (SI).
 * @returns Family-independent addressing, inspection scale and physical metadata controls. */
export function common(radiusM: number, density: number) {
  const g = "Body";
  return {
    seed: dial(g, "Surface seed", 156, 0, 0xffffffff, 1),
    lod: choice(g, "Detail", "near", { near: "Near", mid: "Middle", far: "Far" }),
    radiusM: dial(g, "Physical reference radius", radiusM, 1, 500000000, 1, "m"),
    density: dial(g, "Mean density", density, 1, 30000, 1, "kg/m³"),
    tilt: dial(g, "Axis tilt", 23, -180, 180, 1, "°"),
    longitude: dial(g, "Prime meridian", 0, -180, 180, 1, "°"),
  };
}
export type Body = Settings<ReturnType<typeof common>>;
/** @param lod - Requested representation. @param near - Close inspection. @param mid - System view.
 * @param far - Distant view. @returns Exactly one independently budgeted sampling rate. */
export function rate(lod: Body["lod"], near: number, mid: number, far: number): number {
  return lod === "near" ? near : lod === "mid" ? mid : far;
}
/** @param body - Scale and bulk inputs. @returns Spherical reference estimates only.
 * Neither artistic relief nor the one-display-metre inspector globe feeds Newtonian quantities. */
export function facts(body: Body) {
  const mass = ((4 * Math.PI) / 3) * body.radiusM ** 3 * body.density;
  return {
    primaryRadius: 1,
    radiusM: body.radiusM,
    densityKgM3: body.density,
    referenceMassKg: mass,
    referenceGravityMS2: surfaceGravityMS2(mass, body.radiusM),
    referenceEscapeMS: escapeVelocityMS(mass, body.radiusM),
    lod: body.lod,
    seed: body.seed,
  };
}
