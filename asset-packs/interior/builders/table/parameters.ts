import { ContractFault } from "@scenurgy/contracts";

/** Assigned dining or work surface and its coherent wood frame. */
export interface TableParameters {
  /** Tabletop extent along the longest intended approach axis, metres. */ readonly width: number;
  /** Tabletop extent between long sides, metres. */ readonly depth: number;
  /** Finished upper surface above the asset's floor, metres. */ readonly surfaceHeight: number;
  /** Solid top slab thickness, metres. */ readonly topThickness: number;
  /** Main supporting stock width, metres. */ readonly stockWidth: number;
  /** Leg, apron and stretcher topology. */ readonly style: "apron" | "trestle";
  /** Common material treatment and corresponding density. */ readonly wood: "oak" | "walnut";
}

/** Public table scalar limits and omission defaults in canonical metres. */
export const tableDimensions = Object.freeze({
  width: Object.freeze({ min: 0.85, max: 2.6, default: 1.48, unit: "m" }),
  depth: Object.freeze({ min: 0.62, max: 1.2, default: 0.82, unit: "m" }),
  surfaceHeight: Object.freeze({ min: 0.68, max: 0.93, default: 0.76, unit: "m" }),
  topThickness: Object.freeze({ min: 0.028, max: 0.085, default: 0.044, unit: "m" }),
  stockWidth: Object.freeze({ min: 0.052, max: 0.124, default: 0.079, unit: "m" }),
});

/** @param fields - Plain data assignments. @param key - Declared scalar parameter. @returns Valid finite assigned metres or the omission default. */
function dimension(
  fields: Readonly<Record<string, unknown>>,
  key: keyof typeof tableDimensions,
): number {
  const range = tableDimensions[key];
  const value = Object.hasOwn(fields, key) ? fields[key] : range.default;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < range.min ||
    value > range.max
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/table/" + key,
      "Dimension outside table construction range",
    );
  return value;
}

/**
 * Decode one coherent finite table specification. Defaulting an explicit
 * invalid value would change a constraint, so only omissions select defaults.
 * @param value - Canonical provider assignments under the trusted catalog.
 * @returns Exact parameters used by the construction algorithm.
 */
export function decodeTableParameters(value: unknown): TableParameters {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new ContractFault("InvalidRequirement", "/table", "Expected table parameters");
  const fields = value as Readonly<Record<string, unknown>>;
  const allowed = new Set([...Object.keys(tableDimensions), "style", "wood"]);
  if (Object.keys(fields).some((key) => !allowed.has(key)))
    throw new ContractFault("InvalidRequirement", "/table", "Unexpected table parameter");
  const style = Object.hasOwn(fields, "style") ? fields.style : "apron";
  const wood = Object.hasOwn(fields, "wood") ? fields.wood : "oak";
  if (style !== "apron" && style !== "trestle")
    throw new ContractFault(
      "InvalidRequirement",
      "/table/style",
      "Invalid table construction family",
    );
  if (wood !== "oak" && wood !== "walnut")
    throw new ContractFault("InvalidRequirement", "/table/wood", "Invalid table wood treatment");
  return {
    width: dimension(fields, "width"),
    depth: dimension(fields, "depth"),
    surfaceHeight: dimension(fields, "surfaceHeight"),
    topThickness: dimension(fields, "topThickness"),
    stockWidth: dimension(fields, "stockWidth"),
    style,
    wood,
  };
}
