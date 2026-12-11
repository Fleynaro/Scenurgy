import type { OperationObservation } from "@scenurgy/telemetry";
import { solveRiverLevels } from "./river-level";
import { locateReach } from "./river-reach-contract";
import type {
  ReachLayout,
  ReachPhase,
  RiverReachMesh,
  RiverReachOptions,
  RiverReachRequest,
  RiverReachResult,
  RiverReachVerification,
} from "./river-reach-contract";
import { measureReach } from "./river-reach-measure";
import type { LakeBank } from "./water-bank";

/** @param bank - Actual final one-tile indexed terrain, not its original noise recipe.
 * @param request - A complete pinned constant-width guide and grade/depth/collar restrictions.
 * @param options - Bounded host work and aggregate diagnostics, optional.
 * @returns A deterministic transferable water strip and a checked wet reservation, or no geometry.
 * A fixed-profile failure never rejects other routes, surface compositions, or valid wider-scope surveys.
 */
export function buildRiverReach(
  bank: LakeBank,
  request: RiverReachRequest,
  options: RiverReachOptions = {},
): RiverReachResult {
  return observed("nature.hydrology.build_reach", bank, request, options, () => {
    const layout = locateReach(bank, request, options);
    if (layout.kind !== "Layout") return layout;
    const profile = solveRiverLevels(request.profile, { maxStations: 128 });
    if (profile.kind === "IncompatibleProfile") return { kind: "Rejected", reason: "Profile" };
    if (profile.kind !== "Witness") return profile;
    const mesh = emitStrip(bank, layout, profile.levelsMm);
    if (!mesh) return { kind: "Unknown", reason: "MeshPrecision" };
    const actual = measureReach(bank, request, mesh, layout);
    return actual.kind === "Verified"
      ? { kind: "Witness", footprint: actual.footprint, mesh }
      : actual;
  });
}

/** @param bank - Current authoritative, final terrain triangle buffers.
 * @param request - Original shared guide, bank identity and semantic requirements, not claimed output.
 * @param mesh - Detached proposal after transport; no solver metadata or self-reported metrics are trusted.
 * @param options - Host budget and optional OTel observation.
 * @returns Independent proof from actual terrain/water positions AND indices, or a typed refusal.
 */
export function verifyRiverReach(
  bank: LakeBank,
  request: RiverReachRequest,
  mesh: RiverReachMesh,
  options: RiverReachOptions = {},
): RiverReachVerification {
  return observed("nature.hydrology.verify_reach", bank, request, options, () => {
    const layout = locateReach(bank, request, options);
    return layout.kind === "Layout" ? measureReach(bank, request, mesh, layout) : layout;
  });
}

/** @param bank - Local tile address copied into the proposal.
 * @param layout - Fixed cardinal footprint and station order.
 * @param levels - Passive solver's admissible integer millimetres for the same ordered guide.
 * @returns Water triangles or undefined when Float32 metres cannot exactly represent that assignment. */
function emitStrip(
  bank: LakeBank,
  layout: ReachLayout,
  levels: readonly number[],
): RiverReachMesh | undefined {
  const { wet, knots } = layout;
  const rows = knots.map((u, i) => ({ u, y: Number(levels[i]) })).sort((a, b) => a.u - b.u);
  const positions = new Float32Array(rows.length * 6),
    normals = new Float32Array(positions.length),
    indices = new Uint16Array((rows.length - 1) * 6);
  for (const [i, row] of rows.entries()) {
    const before = rows[Math.max(i - 1, 0)],
      after = rows[Math.min(i + 1, rows.length - 1)];
    if (!before || !after) throw Error("Missing river surface tangent");
    // A derivative in mm/mm is also metres/metre. The centred secant blends shading at a grade break;
    // the two actual planar strips retain the precise corner. No normal participates in the depth proof.
    const slope = (after.y - before.y) / (after.u - before.u),
      scale = Math.hypot(slope, 1);
    for (const [j, v] of [wet.minV, wet.maxV].entries()) {
      const x = wet.axis === "x" ? row.u : v,
        z = wet.axis === "z" ? row.u : v;
      const offset = 6 * i + 3 * j,
        y = row.y;
      const point = [Math.fround(x / 1000), Math.fround(y / 1000), Math.fround(z / 1000)] as const;
      if (point[0] * 1000 !== x || point[1] * 1000 !== y || point[2] * 1000 !== z) return undefined;
      positions.set(point, offset);
      normals.set(
        [wet.axis === "x" ? -slope / scale : 0, 1 / scale, wet.axis === "z" ? -slope / scale : 0],
        offset,
      );
    }
    if (i + 1 < rows.length) {
      const a = 2 * i,
        b = a + 1,
        c = a + 2,
        d = a + 3;
      indices.set(wet.axis === "x" ? [a, b, d, a, d, c] : [a, c, d, a, d, b], 6 * i);
    }
  }
  return {
    frame: bank.frame,
    sourceDigest: bank.samplerDigest,
    cell: { ...bank.cell },
    positions,
    normals,
    indices,
  };
}

/** @param phase - Fixed low-cardinality operation. @param bank - Source for the aggregate face count.
 * @param request - Source for the aggregate station count. @param options - Optional OTel facade.
 * @param run - Authoritative computation; exporter failure never fabricates or suppresses a result.
 * @returns The unchanged terminal operation result, preserving programming/contract errors. */
function observed<R extends RiverReachResult | RiverReachVerification>(
  phase: ReachPhase,
  bank: LakeBank,
  request: RiverReachRequest,
  options: RiverReachOptions,
  run: () => R,
): R {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.(phase);
  } catch {
    /* Best-effort telemetry. */
  }
  let result: R | undefined;
  try {
    result = run();
    return result;
  } finally {
    try {
      span?.finish(
        result ? "ok" : "error",
        result && "reason" in result ? result.reason : (result?.kind ?? "Invalid"),
        {
          "scenurgy.hydrology.stations": request.profile.stations.length,
          "scenurgy.hydrology.bank_triangles": bank.indices.length / 3,
        },
      );
    } catch {
      /* Diagnostics must not influence generation or commitment. */
    }
  }
}
