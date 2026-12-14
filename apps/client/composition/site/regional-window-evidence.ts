import { covers } from "@scenurgy/generation/routes/coverage";
import { literalFaces, literalTick } from "@scenurgy/settlement-pack/transport/literal-exact";
import type { Cell } from "@scenurgy/settlement-pack";
import type { Vec3 } from "@scenurgy/contracts";
import type { inspectRegionalCandidateBearing } from "./regional-bearing";

type Bearing = Extract<
  Awaited<ReturnType<typeof inspectRegionalCandidateBearing>>,
  { kind: "BearingCandidate" }
>;
const collarM = 0.125;
const halfWalkM = 0.5;
const streams = ["geometry", "collision"] as const;

/** Verify a one-metre pavement witness across the exact logical region cut
 * using the literal indexed draw and contact faces of both detached LODs.
 * This is not the nearby native page's half-pitch-offset seam, a renderer
 * alignment estimate, a road port or a grant to build another body. */
export function measureWindowCrossing(bearing: Bearing, cutMm: number, signal: AbortSignal) {
  const { edge, originMm, fromMm, toMm, widthMm } = bearing.evidence;
  const axis = edge.axis,
    orth = axis === 0 ? 1 : 0;
  const topMm = bearing.frontage?.worldMm[1];
  if (
    topMm === undefined ||
    !Number.isSafeInteger(cutMm) ||
    fromMm[axis] > cutMm - collarM * 1000 ||
    toMm[axis] < cutMm + collarM * 1000 ||
    fromMm[orth] !== toMm[orth] ||
    fromMm[orth] !== originMm[orth] ||
    widthMm < 1000
  )
    return;
  // Move to the small native frame first. Round the sample to that frame's
  // actual vertex precision, never the far absolute World coordinate.
  const along = Math.fround((cutMm - originMm[axis]) / 1000);
  const min = literalTick(along - collarM),
    max = literalTick(along + collarM);
  const a = literalTick(-halfWalkM),
    b = literalTick(halfWalkM);
  const plane = literalTick(Math.fround(topMm / 1000));
  if (
    min === undefined ||
    max === undefined ||
    a === undefined ||
    b === undefined ||
    plane === undefined
  )
    return;
  const rect = axis === 0 ? { x0: min, x1: max, z0: a, z1: b } : { x0: a, x1: b, z0: min, z1: max };
  if (
    bearing.layouts.length !== 2 ||
    bearing.layouts[0]?.level !== 0 ||
    bearing.layouts[1]?.level !== 2
  )
    return;
  let examined = 0;
  for (const { stock } of bearing.layouts)
    for (const stream of streams) {
      signal.throwIfAborted();
      const measured = literalFaces(stock.layer[stream], rect, 8192 - examined);
      if (
        typeof measured === "string" ||
        covers(measured.faces, {
          normal: 1,
          sign: 1,
          plane,
          u: 0,
          v: 2,
          u0: rect.x0,
          u1: rect.x1,
          v0: rect.z0,
          v1: rect.z1,
        }) !== "Covered"
      )
        return;
      examined += measured.examined;
    }
  const worldMm: Vec3 =
    axis === 0 ? [cutMm, topMm, originMm[orth]] : [originMm[orth], topMm, cutMm];
  const endsMm: readonly [Cell, Cell] = [fromMm, toMm];
  return { worldMm, endsMm, witnessWidthMm: 1000, witnessCollarMm: 125, examined };
}
