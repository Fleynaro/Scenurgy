import { rectangularPatch, pointKey } from "./river-patch";
import type { RectangularPatch } from "./river-patch";
import type {
  RiverReachMesh,
  RiverReachRequest,
  RiverReachVerification,
  ReachLayout,
} from "./river-reach-contract";
import type { LakeBank } from "./water-bank";

const badWater = { kind: "Rejected", reason: "WaterGeometry" } as const;
const missingBank = { kind: "Unknown", reason: "BankCoverage" } as const;
const binaryScale = 1n << 149n;

/** @param bank - Exact indexed source mesh. @param request - The same immutable guide and terrain pin.
 * @param water - Untrusted candidate geometry; never trust planner-reported levels, bounds or areas.
 * @param layout - Validated single-tile coordinate frame and explicit survey/collar.
 * @returns A checked exclusion footprint or a refusal scoped to this candidate; no World mutation.
 */
export function measureReach(
  bank: LakeBank,
  request: RiverReachRequest,
  water: RiverReachMesh,
  layout: ReachLayout,
): RiverReachVerification {
  const { profile } = request,
    { wet, collar, centreV, knots } = layout;
  if (
    water.frame !== bank.frame ||
    water.sourceDigest !== bank.samplerDigest ||
    water.cell.x !== bank.cell.x ||
    water.cell.z !== bank.cell.z
  )
    return { kind: "Unknown", reason: "StaleBank" };
  // This edition emits two side vertices per station, not decorative, unused or overlaid geometry.
  // Bound all candidate costs before decoding; a giant replacement is not an alternative proof.
  if (
    water.positions.length !== knots.length * 6 ||
    water.normals.length !== water.positions.length ||
    water.indices.length !== (knots.length - 1) * 6 ||
    water.normals.some((v, i) => !Number.isFinite(v) || (i % 3 === 1 && v <= 0))
  )
    return badWater;

  let actualWater: RectangularPatch | undefined;
  try {
    actualWater = rectangularPatch(
      { ...bank, positions: water.positions, indices: water.indices },
      wet,
      true,
    );
  } catch (error) {
    if (error instanceof RangeError) return badWater;
    throw error;
  }
  if (!actualWater || actualWater.along.length !== knots.length || actualWater.across.length !== 2)
    return badWater;

  const levels: number[] = [];
  for (const [i, u] of knots.entries()) {
    const left = actualWater.points.get(pointKey(u, wet.minV)),
      right = actualWater.points.get(pointKey(u, wet.maxV));
    if (!left || !right || left.yM !== right.yM) return badWater;
    const y = left.yM * 1000,
      window = profile.stations[i]?.window;
    // Read the surface from actual Float32 triangles and check integer-mm grade directly. This
    // does not rerun the interval solver or compare its own labels/claimed station array to itself.
    if (
      !window ||
      !Number.isSafeInteger(y) ||
      y < window.minMm ||
      y > window.maxMm ||
      (i === 0 && y !== profile.sourceMm) ||
      (i === knots.length - 1 && y !== profile.outletMm)
    )
      return badWater;
    if (i > 0) {
      const prior = levels[i - 1],
        priorU = knots[i - 1];
      if (prior === undefined || priorU === undefined)
        throw Error("Missing bounded river predecessor");
      const scaledDrop = (prior - y) * 1000,
        run = Math.abs(u - priorU);
      if (
        scaledDrop < profile.minGradePermille * run ||
        scaledDrop > profile.maxGradePermille * run
      )
        return badWater;
    }
    levels.push(y);
  }

  let ground: RectangularPatch | undefined;
  try {
    ground = rectangularPatch(bank, collar, false);
  } catch (error) {
    // An invalid/absent substrate cannot establish either dryness or an impossible river.
    if (error instanceof RangeError) return missingBank;
    throw error;
  }
  if (
    !ground ||
    ![wet.minV, centreV, wet.maxV].every((v) => ground.across.includes(v)) ||
    !knots.every((u) => ground.along.includes(u))
  )
    return missingBank;

  // Heights on both triangulations are piecewise affine. The terrain has actual boundaries at
  // both shores, the entire centreline, and every grade change. Thus comparison at every vertex
  // proves the sign along each whole edge/face, including intermediate ridges missed by endpoint tests.
  // Precompute the rational water level once per measured row, in increasing spatial (not flow) order.
  const rows = knots
    .map((u, i) => ({ u, level: BigInt(Number(levels[i])) }))
    .sort((a, b) => a.u - b.u);
  const planes = new Map<number, { readonly level: bigint; readonly run: bigint }>();
  let segment = 0;
  for (const u of ground.along) {
    while (segment + 1 < rows.length - 1 && u > Number(rows[segment + 1]?.u)) segment++;
    const a = rows[segment],
      b = rows[segment + 1];
    if (!a || !b) throw Error("Incomplete verified river section");
    const run = BigInt(b.u - a.u);
    planes.set(u, {
      level: (a.level * BigInt(b.u - u) + b.level * BigInt(u - a.u)) * binaryScale,
      run,
    });
  }
  for (const p of ground.points.values()) {
    const plane = planes.get(p.u);
    if (!plane) throw Error("Missing verified water-plane interval");
    // Every finite Float32 in metres becomes an exact integer after multiplying by 2^149,
    // including subnormals. BigInt relates that actual Y to the rational interpolated level:
    // neither an epsilon nor nearest-mm rounding may turn a pinhole/weir into hard evidence.
    const depth = plane.level - BigInt(p.yM * 2 ** 149) * 1000n * plane.run;
    if (p.v === wet.minV || p.v === wet.maxV) {
      if (depth !== 0n) return { kind: "Rejected", reason: "Shoreline" };
    } else if (p.v < wet.minV || p.v > wet.maxV) {
      if (depth >= 0n) return { kind: "Rejected", reason: "OpenBank" };
    } else if (
      depth <= 0n ||
      (p.v === centreV && depth < BigInt(request.minCenterDepthMm) * binaryScale * plane.run)
    )
      return { kind: "Rejected", reason: "BedDepth" };
  }
  return { kind: "Verified", footprint: layout.footprint };
}
