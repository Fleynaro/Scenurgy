import { carrierPercentages, decodeCarrierParameters } from "../../shared/carrier-parameters";
import type { CarrierControls } from "../../shared/carrier-parameters";
import { starKey } from "../cruiser/identity";

/** Repeatable Providence-class design used by the Invisible Hand subject. */
export const providenceDesign = starKey("providence-v1");

/** Controls exposed in metres and percentages by both the worker and the gallery. */
export const ranges = { length: { min: 800, max: 1500, step: 1 }, ...carrierPercentages } as const;

/** Blue Separatist ribbon, striped blockade markings, and graphite enamel. */
export const liveries = ["separatist", "blockade", "graphite"] as const;

/** A complete ship assignment also fixes the class and the chosen paint scheme. */
export interface HandParameters extends CarrierControls {
  /** Scoped design edition shared by every Providence instance. */
  readonly design: typeof providenceDesign;
  /** Hull paint and teardrop markings, independent of the switch for the Separatist insignia. */
  readonly livery: (typeof liveries)[number];
}

/** The flagship's 1,088 m standard exterior with both lateral hangars fully open. */
export const defaults = {
  length: 1088,
  beam: 100,
  bridgeHeight: 100,
  bayOpening: 100,
  panelDensity: 85,
  engineGlow: 85,
  runningLights: true,
  livery: "separatist",
  insignia: true,
} as const satisfies Omit<HandParameters, "design">;

/** @param input - Sparse director or editor assignment. @returns The complete admitted Providence exterior. */
export function decodeHandParameters(input: unknown): HandParameters {
  return decodeCarrierParameters(input, {
    design: providenceDesign,
    defaults,
    ranges,
    liveries,
    path: "/invisible-hand",
    diagnostic: "Unsupported Providence assignment",
  });
}
