import { ContractFault } from "@scenurgy/contracts";

/** Assigned joinery dimensions and coherent construction choices. */
export interface ChairParameters {
  /** Seat width in metres. */ readonly width: number;
  /** Seat depth in metres. */ readonly depth: number;
  /** Height in metres of the actual top sitting surface. */ readonly seatHeight: number;
  /** Height in metres of the top of the back above the sitting surface. */ readonly backHeight: number;
  /** Width of the square leg stock in metres. */ readonly legWidth: number;
  /** Backward lean of the posts in radians from vertical. */ readonly lean: number;
  /** Construction family with its own coherent part set. */ readonly style:
    | "ladder"
    | "upholstered";
  /** Wood body treatment and physical density family. */ readonly wood: "oak" | "walnut";
}

/** Version-one scalar controls, shared with future provider-derived forms. */
export const chairDimensions = Object.freeze({
  width: Object.freeze({ min: 0.42, max: 0.69, default: 0.51, unit: "m" }),
  depth: Object.freeze({ min: 0.4, max: 0.62, default: 0.49, unit: "m" }),
  seatHeight: Object.freeze({ min: 0.4, max: 0.56, default: 0.46, unit: "m" }),
  backHeight: Object.freeze({ min: 0.29, max: 0.58, default: 0.43, unit: "m" }),
  legWidth: Object.freeze({ min: 0.038, max: 0.064, default: 0.045, unit: "m" }),
  lean: Object.freeze({ min: 0.035, max: 0.19, default: 0.117, unit: "rad" }),
});

/** @param fields - Validated field table. @param key - Declared scalar. @returns Canonical value or documented default. */
function scalar(
  fields: Readonly<Record<string, unknown>>,
  key: keyof typeof chairDimensions,
): number {
  const bounds = chairDimensions[key];
  // Defaults apply only to omitted assignments. Explicit null has no
  // dimensional meaning and must remain an input error.
  const value = Object.hasOwn(fields, key) ? fields[key] : bounds.default;
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < bounds.min ||
    value > bounds.max
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/chair/" + key,
      "Chair dimension outside the construction range",
    );
  return value;
}

/** @param value - Validated plain-data parameters. @returns Exact assigned values for one deterministic construction. */
export function decodeChairParameters(value: unknown): ChairParameters {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    throw new ContractFault("InvalidRequirement", "/chair", "Expected chair parameters");
  const fields = value as Readonly<Record<string, unknown>>;
  const allowed = new Set([...Object.keys(chairDimensions), "style", "wood"]);
  if (Object.keys(fields).some((key) => !allowed.has(key)))
    throw new ContractFault("InvalidRequirement", "/chair", "Unexpected chair parameter");
  const style = Object.hasOwn(fields, "style") ? fields.style : "ladder",
    wood = Object.hasOwn(fields, "wood") ? fields.wood : "oak";
  if (style !== "ladder" && style !== "upholstered")
    throw new ContractFault(
      "InvalidRequirement",
      "/chair/style",
      "Unsupported chair construction family",
    );
  if (wood !== "oak" && wood !== "walnut")
    throw new ContractFault("InvalidRequirement", "/chair/wood", "Unsupported wood treatment");
  return {
    width: scalar(fields, "width"),
    depth: scalar(fields, "depth"),
    seatHeight: scalar(fields, "seatHeight"),
    backHeight: scalar(fields, "backHeight"),
    legWidth: scalar(fields, "legWidth"),
    lean: scalar(fields, "lean"),
    style,
    wood,
  };
}
