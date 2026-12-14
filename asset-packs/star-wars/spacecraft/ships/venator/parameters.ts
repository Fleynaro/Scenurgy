import { carrierPercentages, decodeCarrierParameters } from "../../shared/carrier-parameters";
import type { CarrierControls } from "../../shared/carrier-parameters";
import { starKey } from "../cruiser/identity";

/** Repeatable Venator class edition shared by the manifest and its procedural recipes. */
export const venatorDesign = starKey("venator-v1");

/** Editor bounds and admission limits. Only the gallery rounds measurements to its slider step. */
export const ranges = { length: { min: 850, max: 1450, step: 1 }, ...carrierPercentages } as const;

/** Exterior schemes available to any hull assignment. */
export const liveries = ["republic", "scarlet", "cobalt", "graphite"] as const;

/** Complete assignment stored alongside the seed in a prepared Venator recipe. */
export interface VenatorParameters extends CarrierControls {
  /** Scoped class edition, shared by every instance of the design. */
  readonly design: typeof venatorDesign;
  /** Paint scheme for recognition markings. */
  readonly livery: (typeof liveries)[number];
}

/** The standard closed-hangar ship used for omitted assignments and the first gallery preset. */
export const defaults = {
  length: 1137,
  beam: 100,
  bridgeHeight: 100,
  bayOpening: 0,
  panelDensity: 85,
  engineGlow: 85,
  runningLights: true,
  livery: "republic",
  insignia: true,
} as const satisfies Omit<VenatorParameters, "design">;

/** @param input - Sparse director or gallery assignments. @returns Validated complete class parameters. */
export function decodeVenatorParameters(input: unknown): VenatorParameters {
  return decodeCarrierParameters(input, {
    design: venatorDesign,
    defaults,
    ranges,
    liveries,
    path: "/venator",
    diagnostic: "Unsupported Venator assignment",
  });
}
