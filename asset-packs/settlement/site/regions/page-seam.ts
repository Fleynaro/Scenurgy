import { frontierSide } from "../frontier";
import { directions } from "../lattice";
import type { Cell, SitePlacement } from "../model";

type Footprint = Pick<SitePlacement, "at" | "turn" | "width" | "depth">;
export interface FoundationCut {
  /** Page containing the foundation centre, not a second placement. */ readonly home: Cell;
  /** Only a transverse cut retains the entrance and complete landing at home. */ readonly side?: true;
  /** Page containing the street-side or side-wall station strip. */ readonly peer: Cell;
  /** Signed direction of the outward crossing along the selected axis. */ readonly step: 1 | -1;
  /** Signed station X or Z; mesh coordinates use 0 or 2 instead. */ readonly axis: 0 | 1;
}

/** @param side - A separately commissioned lateral split, not the front strip grant.
 * @param lot - Complete odd reservation in the original station grid.
 * @returns Undefined for a single-owner page as before, false for an unsupported
 * split, or one precisely recoverable home/guest cut. Do not infer membership
 * from a translated vertex, a camera position or caller-supplied second owner. */
export function foundationCut(
  { at: [x, z], turn, width, depth }: Footprint,
  side = false,
): FoundationCut | false | undefined {
  const hx = ((turn % 2 ? depth : width) - 1) / 2,
    hz = ((turn % 2 ? width : depth) - 1) / 2;
  const west = Math.floor((x - hx) / frontierSide),
    east = Math.floor((x + hx) / frontierSide);
  const north = Math.floor((z - hz) / frontierSide),
    south = Math.floor((z + hz) / frontierSide);
  if (west === east && north === south) return;
  // A single lateral half-space is sufficient only while the entire
  // depth and public landing belong to the home page. No corner cuts.
  const axis = turn % 2 ? 0 : 1;
  const step = directions[turn][axis];
  if (step !== 1 && step !== -1) return false;
  const home: Cell = [Math.floor(x / frontierSide), Math.floor(z / frontierSide)];
  if (turn % 2 ? north !== south : west !== east) {
    if (
      !side ||
      (east !== west && north !== south) ||
      width < 3 ||
      width >= frontierSide ||
      depth < 3 ||
      depth >= frontierSide ||
      Math.floor(((axis ? z : x) + (step * (depth + 1)) / 2) / frontierSide) !== home[axis]
    )
      return false;
    // Integer membership is only a coarse gate. An angled aperture
    // can still straddle this line even with a clean station centre:
    // splitStock checks all of its physical vertices before publication.
    const transverse = axis ? 0 : 1;
    const shift = (transverse ? north : west) < home[transverse] ? -1 : 1;
    const peer: Cell = transverse ? [home[0], home[1] + shift] : [home[0] + shift, home[1]];
    return { axis: transverse, step: shift, home, peer, side: true };
  }
  // Only one row facing the landing may cross under the original grant.
  const start = (axis ? z : x) - home[axis] * frontierSide;
  if (
    depth < 3 ||
    depth >= frontierSide ||
    start + (step * (depth - 1)) / 2 !== (step === 1 ? frontierSide : -1)
  )
    return false;
  const peer: Cell = axis ? [home[0], home[1] + step] : [home[0] + step, home[1]];
  return { axis, step, home, peer };
}

/** @param bytes - Existing upper bound on the complete native template.
 * @returns A conservative independent reservation on EACH affected page.
 * One native triangle (3×52+24) clips to at most a quad (4×52+48).
 * Neither contact nor colour/normal corner copies are uncharged. */
export const seamCharge = (bytes: number) => Math.ceil((bytes * 256) / 180);

/** @param pitch - Station pitch in metres, not rounded caller units.
 * @returns Whether the exact half-station residual after integer-origin
 * rebasing and the two +/-40 m cuts survive native Float32 conversion. */
export const exactSeamPitch = (pitch: unknown): boolean =>
  typeof pitch === "number" && pitch >= 1 && pitch <= 10 && Number.isInteger(pitch * 32768);
