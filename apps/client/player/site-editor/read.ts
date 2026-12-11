import { ContractFault, decodeStrictJson, parseLocalId } from "@scenurgy/contracts";
import type { Cell, SiteSketch, SiteStyle } from "@scenurgy/settlement-pack";
import { goalNames, goals, itemLabels, layers, relations } from "./sketch";

/** @param path - Form-data location. @param message - Expected value contract. */
function invalid(path: string, message: string): never {
  throw new ContractFault("InvalidRequirement", path, message);
}
/** @param input - Already bounded, strict JSON. @param keys - All supported members.
 * @param path - Path of the object. @returns A record with no unrecognized obligations. */
function object(input: unknown, keys: readonly string[], path: string): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return invalid(path, "Expected an object");
  if (Object.keys(input).some((key) => !keys.includes(key)))
    return invalid(path, "Unknown sketch field");
  return input as Record<string, unknown>;
}
/** @param input - Already decoded wire node. @param limit - Largest accepted count.
 * @param path - Pointer for invalid or excessive input; validates before mapping. */
function list(input: unknown, limit: number, path: string): readonly unknown[] {
  if (!Array.isArray(input)) return invalid(path, "Expected an array");
  if (input.length > limit)
    throw new ContractFault("BudgetExceeded", path, "Sketch count exceeds the authoring limit");
  return input;
}
/** @param input - Numeric input. @param min - Inclusive lower bound. @param max - Inclusive upper bound.
 * @param path - Source pointer. @param integral - Require an exact integer, e.g. a grid index. */
function number(input: unknown, min: number, max: number, path: string, integral = false): number {
  if (
    typeof input !== "number" ||
    !Number.isFinite(input) ||
    input < min ||
    input > max ||
    (integral && !Number.isInteger(input))
  )
    return invalid(path, "Number outside the supported sketch bounds");
  return input;
}
/** @param input - Symbol identity. @param vocabulary - Installed data keys only.
 * @param path - Source pointer. @returns A known form, brush channel or relation. */
function member<T extends Record<string, string>>(
  input: unknown,
  vocabulary: T,
  path: string,
): Extract<keyof T, string> {
  if (typeof input !== "string" || !Object.hasOwn(vocabulary, input))
    return invalid(path, "Unknown sketch choice");
  return input as Extract<keyof T, string>;
}
/** @param input - Complete style record. @param path - Position in the sketch. */
function style(input: unknown, path: string): SiteStyle {
  const row = object(input, ["period", "hue", "richness"], path);
  return {
    period: number(row.period, 0, 1, path + "/period"),
    hue: number(row.hue, 0, 360, path + "/hue"),
    richness: number(row.richness, 0, 1, path + "/richness"),
  };
}

/** Decode the compound basic form before it reaches a typed TS combinator. Director JSON uses
 * the public admission path directly, preserving its exact tokens and any additional vocabulary.
 * @param raw - Serialized basic form value, possibly from an external headless caller.
 * @returns Known sketch data; hostile keys, dropped requirements and unbounded arrays are rejected. */
export function readSiteSketch(raw: string): SiteSketch {
  const root = object(
    decodeStrictJson(raw),
    [
      "size",
      "cellSize",
      "style",
      "relief",
      "vegetation",
      "rivers",
      "lakes",
      "samples",
      "items",
      "links",
    ],
    "",
  );
  const size = number(root.size, 5, 48, "/size", true);
  const coordinate = (input: unknown, path: string) => number(input, 0, size - 1, path, true);
  const cell = (input: unknown, path: string): Cell => {
    const pair = list(input, 2, path);
    if (pair.length !== 2) return invalid(path, "Expected an X/Z grid coordinate");
    return [coordinate(pair[0], path + "/0"), coordinate(pair[1], path + "/1")];
  };
  return {
    size,
    cellSize: number(root.cellSize, 1, 10, "/cellSize"),
    style: style(root.style, "/style"),
    relief: number(root.relief, 0, 40, "/relief"),
    vegetation: number(root.vegetation, 0, 1, "/vegetation"),
    rivers: number(root.rivers, 0, 3, "/rivers", true),
    lakes: number(root.lakes, 0, 3, "/lakes", true),
    samples: list(root.samples, 4096, "/samples").map((entry, i) => {
      const path = "/samples/" + String(i),
        row = object(entry, ["at", "layer", "value"], path);
      const layer = member(row.layer, layers, path + "/layer");
      return {
        at: cell(row.at, path + "/at"),
        layer,
        value: number(
          row.value,
          0,
          1,
          path + "/value",
          ["water", "road", "exclude", "clear"].includes(layer),
        ),
      };
    }),
    items: list(root.items, 80, "/items").map((entry, i) => {
      const path = "/items/" + String(i),
        row = object(entry, ["id", "form", "uses", "pin", "region", "floors", "style"], path);
      const uses =
        row.uses === undefined
          ? []
          : list(row.uses, goalNames.length, path + "/uses").map((use, index) =>
              member(use, goals, path + "/uses/" + String(index)),
            );
      if (new Set(uses).size !== uses.length)
        return invalid(path + "/uses", "Duplicate functional use");
      let region: readonly [number, number, number, number] | undefined;
      if (row.region !== undefined) {
        const values = list(row.region, 4, path + "/region");
        if (values.length !== 4) return invalid(path + "/region", "Expected complete grid bounds");
        region = [
          coordinate(values[0], path + "/region/0"),
          coordinate(values[1], path + "/region/1"),
          coordinate(values[2], path + "/region/2"),
          coordinate(values[3], path + "/region/3"),
        ];
        if (region[0] > region[2] || region[1] > region[3])
          return invalid(path + "/region", "Expected ordered grid bounds");
      }
      return {
        id: parseLocalId(row.id, path + "/id"),
        form: member(row.form, itemLabels, path + "/form"),
        ...(uses.length && { uses }),
        ...(row.pin !== undefined && { pin: cell(row.pin, path + "/pin") }),
        ...(region && { region }),
        ...(row.floors !== undefined && {
          floors: number(row.floors, 1, 12, path + "/floors", true),
        }),
        ...(row.style !== undefined && { style: style(row.style, path + "/style") }),
      };
    }),
    links: list(root.links, 4096, "/links").map((entry, i) => {
      const path = "/links/" + String(i),
        row = object(entry, ["from", "to", "kind", "distance"], path);
      const pair = {
        from: parseLocalId(row.from, path + "/from"),
        to: parseLocalId(row.to, path + "/to"),
      };
      const kind = member(row.kind, relations, path + "/kind");
      if (kind === "servedBy") {
        if (row.distance !== undefined)
          return invalid(path, "Specify a distance as a separate spatial constraint");
        return { ...pair, kind };
      }
      return {
        ...pair,
        kind,
        distance: number(
          row.distance,
          kind === "connect" ? 1 : 0,
          kind === "connect" ? 1 : 96,
          path + "/distance",
          true,
        ),
      };
    }),
  };
}
