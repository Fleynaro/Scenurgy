import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import type { choice, range, toggle } from "./fields";

type Control = ReturnType<typeof range | typeof choice | typeof toggle>;
/** Scalar wire types follow the admitted field domains, including literal choices. */
export type Pins<T extends Record<string, Control>> = { readonly [K in keyof T]: T[K]["initial"] };

/** @param schema - Keyed scalar domains from the Buildings declarations.
 * @param source - Sparse programmatic assignments or fully materialised inspector values.
 * @returns A detached, frozen recipe. Reject unknown fields and non-finite
 * coordinates before the planner or renderer can observe them. */
export function readPins<T extends Record<string, Control>>(schema: T, source: unknown): Pins<T> {
  if (
    !source ||
    typeof source !== "object" ||
    Array.isArray(source) ||
    Object.keys(source).some((k) => !Object.hasOwn(schema, k))
  )
    throw new ContractFault(
      "InvalidAsset",
      "/industrial",
      "Expected known construction parameters",
    );
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(schema)) {
    const value: unknown = Object.hasOwn(source, key) ? Reflect.get(source, key) : field.initial;
    if (
      field.kind === "range"
        ? typeof value === "number" &&
          Number.isFinite(value) &&
          value >= field.min &&
          value <= field.max &&
          (field.step !== 1 || Number.isSafeInteger(value))
        : field.kind === "select"
          ? field.options.some((o) => o.value === value)
          : typeof value === "boolean"
    )
      out[key] = value;
    else
      throw new ContractFault(
        "InvalidAsset",
        "/industrial/" + key,
        "Invalid construction parameter",
      );
  }
  return Object.freeze(out) as Pins<T>;
}

/** @param groups - Shared and builder-local groups. @returns Inspector fields;
 * distance LOD is chosen by the host separately from the physical recipe. */
export function inspectFields(groups: Record<string, Record<string, Control>>): GalleryField[] {
  return [
    {
      key: "lod",
      kind: "select",
      group: "Representation",
      label: "Geometry detail",
      options: [
        { value: "near", label: "Near" },
        { value: "mid", label: "Mid" },
        { value: "far", label: "Far" },
      ],
    },
    ...Object.entries(groups).flatMap(([group, members]) =>
      Object.entries(members).map(([key, { initial, ...field }]) => ({
        ...field,
        key,
        group,
        help: "Default " + String(initial),
      })),
    ),
  ];
}
