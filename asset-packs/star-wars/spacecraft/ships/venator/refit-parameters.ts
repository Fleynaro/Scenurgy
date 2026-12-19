import { ContractFault } from "@scenurgy/contracts";
import { decodeCarrierParameters } from "../../shared/carrier-parameters";
import { starKey } from "../cruiser/identity";
import { defaults, liveries, ranges } from "./parameters";
import type { VenatorParameters } from "./parameters";

/** New operation and design: never reinterpret a v1 replay as a room installation. */
export const venatorRefitProvider = starKey("venatorRefit");
export const venatorRefitDesign = starKey("venator-v2");

/** Complete static carrier recipe. The isolated installation adds interiors only
 * when requested; this operation owns the machined faces that accept them. */
export interface VenatorRefitParameters extends VenatorParameters {
  /** Reserve the three optical openings for separately rendered modules. */
  readonly includeInteriors: boolean;
  /** The composite hull reserves the starboard socket even when other rooms are absent.
   * Omit for historical standalone shell recipes; these keep their shallow reveal. */
  readonly reserveSideHangar?: boolean;
  /** Reserve the independent port room in the composite without changing
   * historical standalone (only starboard can be occupied) refit recipes. */
  readonly reservePortHangar?: boolean;
  /** Replace the forward visor of both heads in the isolated gallery composition.
   * Omit for older pre-cut hull recipes; these retain their one legacy socket. */
  readonly pairedBridge?: boolean;
  /** Depth of the dock pocket in 1000-unit drawing metres, before length scaling. */
  readonly ventralRecess: number;
  /** Transverse moving stiffeners down each leaf. */ readonly doorRibs: number;
  /** Optional recognition strip under the nose and two markings under the fins. */
  readonly keelMarkings: boolean;
}

export const refitDefaults = {
  ...defaults,
  includeInteriors: false,
  reserveSideHangar: false,
  reservePortHangar: false,
  pairedBridge: false,
  ventralRecess: 9,
  doorRibs: 24,
  keelMarkings: true,
} as const satisfies Omit<VenatorRefitParameters, "design">;

// The deepest admitted pocket stays below both finished hangar floors. The
// maximum rib frequency leaves over eight metres between consecutive ribs.
export const refitRanges = {
  ...ranges,
  ventralRecess: { min: 4, max: 14, step: 0.1 },
  doorRibs: { min: 6, max: 48, step: 1 },
} as const;

/** @param input - Sparse director assignments or the complete verified recipe.
 * @returns Exact v2 assignments; invalid pins never silently select defaults.
 */
export function decodeVenatorRefitParameters(input: unknown): VenatorRefitParameters {
  const path = "/venator-refit";
  const common = decodeCarrierParameters(input, {
    design: venatorRefitDesign,
    defaults: refitDefaults,
    ranges: refitRanges,
    liveries,
    path,
    diagnostic: "Unsupported Venator refit assignment",
  });
  // The common codec has checked all keys including the extension. Validate
  // their domains here so an explicit null, undefined or false stays distinct.
  const fields = input as Readonly<Record<string, unknown>>;
  function reject(key: string): never {
    throw new ContractFault(
      "InvalidRequirement",
      path + "/" + key,
      "Invalid Venator refit setting",
    );
  }
  function toggle(
    key:
      | "includeInteriors"
      | "keelMarkings"
      | "reserveSideHangar"
      | "reservePortHangar"
      | "pairedBridge",
  ) {
    const value = Object.hasOwn(fields, key) ? fields[key] : refitDefaults[key];
    if (typeof value !== "boolean") reject(key);
    return value;
  }
  function measurement(key: "ventralRecess" | "doorRibs") {
    const value = Object.hasOwn(fields, key) ? fields[key] : refitDefaults[key];
    const { min, max } = refitRanges[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < min ||
      value > max ||
      (key === "doorRibs" && !Number.isInteger(value))
    )
      reject(key);
    return value;
  }
  return {
    ...common,
    includeInteriors: toggle("includeInteriors"),
    ...(toggle("reserveSideHangar") && { reserveSideHangar: true }),
    ...(toggle("reservePortHangar") && { reservePortHangar: true }),
    keelMarkings: toggle("keelMarkings"),
    ...(toggle("pairedBridge") && { pairedBridge: true }),
    ventralRecess: measurement("ventralRecess"),
    doorRibs: measurement("doorRibs"),
  };
}
