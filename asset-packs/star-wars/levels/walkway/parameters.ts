import { ContractFault } from "@scenurgy/contracts";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { walkwayDesign } from "./identity";

/** A choice of geometric primitive, not an era, aesthetic or hidden preset. */
export const shapes = ["span", "arc", "ring", "pad"] as const;
export const patterns = ["bars", "grid", "edge", "none"] as const;
/** Physical controls: [minimum, maximum, editor step, default, label, unit, group].
 * Steps are an editor aid, not an excuse to round authored dimensions at assembly joints.
 * Mass, structural certification, simulated lumens and pedestrian AI are not claimed. */
export const ranges = {
  length: [0.4, 160, 0.1, 15, "Run length", "m", "Footprint"],
  radius: [0.35, 32, 0.05, 2.2, "Centreline / pad radius", "m", "Footprint"],
  sweepDegrees: [-355, 355, 1, 100, "Signed turn", "°", "Footprint"],
  yawDegrees: [-180, 180, 1, 0, "Start bearing", "°", "Footprint"],
  width: [0.45, 9, 0.05, 1.55, "Tread width", "m", "Footprint"],
  thickness: [0.08, 1.2, 0.01, 0.24, "Structural depth", "m", "Section"],
  bevel: [0, 1, 0.01, 0.62, "Undercut", "", "Section"],
  ribDepth: [0, 0.2, 0.005, 0.035, "Stiffener projection", "m", "Section"],
  pitch: [0.55, 8, 0.05, 1.45, "Target station pitch", "m", "Markings"],
  bars: [1, 6, 1, 3, "Bars per bank", "", "Markings"],
  duty: [0.18, 0.88, 0.01, 0.51, "Station coverage", "", "Markings"],
  spread: [0.15, 0.76, 0.01, 0.6, "Fraction across tread", "", "Markings"],
  gap: [0.08, 0.75, 0.01, 0.31, "Dark fraction per bar", "", "Markings"],
  dashWidth: [0.005, 0.055, 0.001, 0.024, "Edge stripe / width", "", "Markings"],
  dashDuty: [0.15, 0.95, 0.01, 0.72, "Edge dash coverage", "", "Markings"],
  stroke: [0.015, 0.09, 0.005, 0.04, "Grid line / cell", "", "Markings"],
  deckColor: [0, 0xffffff, 1, 0x292c33, "Deck", "", "Finish"],
  trimColor: [0, 0xffffff, 1, 0x454a54, "Fascia", "", "Finish"],
  baseColor: [0, 0xffffff, 1, 0x181c26, "Keel", "", "Finish"],
  lightColor: [0, 0xffffff, 1, 0xe3e8f6, "Light bank", "", "Finish"],
  gridColor: [0, 0xffffff, 1, 0xcfb773, "Grid inlay", "", "Finish"],
  edgeColor: [0, 0xffffff, 1, 0xe3eaf5, "Perimeter", "", "Finish"],
  glow: [0, 3, 0.05, 0.65, "Luminous gain", "×", "Finish"],
  polish: [0, 1, 0.01, 0.42, "Metal polish", "", "Finish"],
  wear: [0, 1, 0.01, 0.12, "Surface wear", "", "Finish"],
} as const;
type Scalar = keyof typeof ranges;
export type Controls = { readonly [K in Scalar]: number } & {
  readonly shape: (typeof shapes)[number];
  readonly stripePattern: (typeof patterns)[number];
  readonly edgeDashes: boolean;
};
export type WalkwayParameters = Controls & { readonly design: typeof walkwayDesign };
const keyNames = Object.keys(ranges) as Scalar[];
const options = (entries: readonly string[]) => entries.map((value) => ({ label: value, value }));
/** The same channel table drives the manual picker and the versioned decoder. */
export const fields: readonly GalleryField[] = [
  {
    key: "shape",
    label: "Plan geometry",
    kind: "select",
    group: "Footprint",
    options: options(shapes),
  },
  {
    key: "stripePattern",
    label: "Centre markings",
    kind: "select",
    group: "Markings",
    options: options(patterns),
  },
  { key: "edgeDashes", label: "Perimeter dashes", kind: "toggle", group: "Markings" },
  ...keyNames.map((key): GalleryField => {
    const [min, max, step, , label, unit, group] = ranges[key];
    const visibleWhen =
      key === "length"
        ? [{ shape: ["span"] }]
        : key === "radius"
          ? [{ shape: ["arc", "ring", "pad"] }]
          : key === "sweepDegrees"
            ? [{ shape: ["arc"] }]
            : key === "width"
              ? [{ shape: ["span", "arc", "ring"] }]
              : key === "stroke"
                ? [{ stripePattern: ["grid"] }]
                : key === "bars" || key === "gap"
                  ? [{ stripePattern: ["bars"] }]
                  : undefined;
    return {
      key,
      min,
      max,
      step,
      label,
      unit,
      group,
      kind: "range",
      ...(max === 0xffffff ? { display: "color" } : {}),
      ...(visibleWhen ? { visibleWhen } : {}),
    };
  }),
];
/** @param key - Parameter that cannot be realized. Throws before allocating geometry. */
export function reject(key: string): never {
  throw new ContractFault(
    "InvalidRequirement",
    "/walkway/" + key,
    "Invalid suspended walkway assignment",
  );
}
/** @param raw - Sparse input or a complete stored recipe. @param complete - Never default missing fields on restore.
 * @returns A complete validated edition without rounding or accepting unrelated controls. */
export function decodeWalkwayParameters(raw: unknown, complete = false): WalkwayParameters {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) reject("parameters");
  const source = raw as Readonly<Record<string, unknown>>;
  for (const k of Object.keys(source))
    if (
      !Object.hasOwn(ranges, k) &&
      !["shape", "stripePattern", "edgeDashes", "design"].includes(k)
    )
      reject(k);
  const read = (key: string, fallback: unknown) =>
    Object.hasOwn(source, key) ? source[key] : complete ? reject(key) : fallback;
  if (read("design", walkwayDesign) !== walkwayDesign) reject("design");
  const shape = shapes.find((s) => s === read("shape", "ring")) ?? reject("shape"),
    stripePattern =
      patterns.find((s) => s === read("stripePattern", "bars")) ?? reject("stripePattern"),
    edgeDashes = read("edgeDashes", true);
  if (typeof edgeDashes !== "boolean") reject("edgeDashes");
  const values = {} as Record<Scalar, number>;
  for (const key of keyNames) {
    const [min, max, step, dflt] = ranges[key],
      v = read(key, dflt);
    if (
      typeof v !== "number" ||
      !Number.isFinite(v) ||
      v < min ||
      v > max ||
      ((key === "bars" || max === 0xffffff) && step === 1 && !Number.isInteger(v))
    )
      reject(key);
    values[key] = v;
  }
  if ((shape === "arc" || shape === "ring") && values.radius - values.width / 2 < 0.08)
    reject("aperture");
  if (shape === "arc" && Math.abs(values.sweepDegrees) < 1) reject("sweepDegrees");
  return { ...values, shape, stripePattern, edgeDashes, design: walkwayDesign };
}
export const defaults = decodeWalkwayParameters({});
