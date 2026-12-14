import type { DurableId } from "@scenurgy/contracts";
import type { GridHeading, SurveyedStation } from "../infrastructure/ground-approach";

/** Framed boundary between two separately measured geometric capabilities. No runtime contact
 * or ability of an actor to traverse follows from a static join. All dimensions are exact mm. */
export interface FlushEntranceReadback {
  /** Verified connector frame, taken from its enclosing geometry witness. */
  readonly exteriorFrame: DurableId;
  readonly connector: {
    readonly from: SurveyedStation;
    readonly to: SurveyedStation;
    readonly halfWidthMm: number;
  };
  /** Measured opening, already checked against actual interior support and obstruction geometry. */
  readonly aperture: {
    readonly frame: DurableId;
    readonly threshold: SurveyedStation;
    readonly outward: GridHeading;
    readonly clearWidthMm: number;
    readonly clearHeightMm: number;
    readonly interiorReachMm: number;
  };
  /** Minimum continuous profile after the seam is joined, not a stylistic preference. */
  readonly profile: {
    readonly widthMm: number;
    readonly heightMm: number;
    readonly interiorReachMm: number;
  };
}

/**
 * @param read - Independent exterior and interior readbacks in the same declared frame.
 * @returns Clear opening width in mm when the approach meets the exact threshold face at grade,
 * is aligned with its outside normal, and has enough clear width, headroom and supported reach.
 * This is a cross-provider boundary check, not a substitute for either geometry verifier.
 */
export function verifyFlushEntrance(read: FlushEntranceReadback): number | undefined {
  const { exteriorFrame, connector, aperture, profile } = read;
  const { from, to, halfWidthMm } = connector;
  const { threshold, outward, frame, clearWidthMm, clearHeightMm, interiorReachMm } = aperture;
  if (
    frame !== exteriorFrame ||
    ![from, to, threshold].every((p) => [p.xMm, p.yMm, p.zMm].every(Number.isSafeInteger)) ||
    ![
      halfWidthMm,
      clearWidthMm,
      clearHeightMm,
      interiorReachMm,
      profile.widthMm,
      profile.heightMm,
      profile.interiorReachMm,
    ].every((value) => Number.isSafeInteger(value) && value > 0) ||
    !Number.isSafeInteger(2 * halfWidthMm) ||
    // Exact equality closes the full seam at grade. Snapping one witness to another could
    // hide a real gap or step and would change an already selected placement.
    to.xMm !== threshold.xMm ||
    to.zMm !== threshold.zMm ||
    to.yMm !== threshold.yMm ||
    from.yMm !== threshold.yMm ||
    halfWidthMm * 2 < profile.widthMm ||
    clearWidthMm < profile.widthMm ||
    clearHeightMm < profile.heightMm ||
    interiorReachMm < profile.interiorReachMm
  )
    return undefined;
  // The start point must lie strictly on the outer side of the threshold, with no lateral
  // shift. A reversed or oblique segment ends at the right point but is not the proved join.
  const facing =
    (outward === "-x" && from.xMm < to.xMm && from.zMm === to.zMm) ||
    (outward === "+x" && from.xMm > to.xMm && from.zMm === to.zMm) ||
    (outward === "-z" && from.zMm < to.zMm && from.xMm === to.xMm) ||
    (outward === "+z" && from.zMm > to.zMm && from.xMm === to.xMm);
  return facing ? clearWidthMm : undefined;
}
