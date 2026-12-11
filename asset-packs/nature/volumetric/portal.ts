import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { cellIndex, denied, observed, readField, subtractiveVolumeVersion } from "./contract";
import type {
  PortalVerification,
  SubtractiveVolume,
  TerrainPortal,
  VolumeOptions,
  VolumeSurface,
} from "./contract";
import { readVolume } from "./readback";
import type { DecodedVolume } from "./readback";

/** @param q - Grant and expected frame. @param p - Exact required rectilinear walk sweep.
 * @param decoded - Solid cells reconstructed independently from the final two-sided closed boundary.
 * @returns A zero-step full-width supported exterior→interior path, closed rock rim and minimum
 * actual overhead cover. This is a static body-envelope test, not a general actor navigator. */
function measure(
  q: SubtractiveVolume,
  p: TerrainPortal,
  decoded: DecodedVolume,
): PortalVerification {
  const n = q.size,
    a = p.axis === "x" ? 0 : 2,
    t = a === 0 ? 2 : 0;
  if (
    !["x", "z"].includes(p.axis) ||
    ![-1, 1].includes(p.direction) ||
    ![
      p.gate,
      p.outsideCells,
      p.insideCells,
      p.widthCells,
      p.headroomCells,
      p.floor,
      p.acrossMin,
    ].every(Number.isSafeInteger) ||
    p.insideCells < 1 ||
    p.outsideCells < 1 ||
    p.widthCells < 1 ||
    p.headroomCells < 1 ||
    p.floor < 1 ||
    p.floor + p.headroomCells >= n[1] ||
    p.acrossMin < 1 ||
    p.acrossMin + p.widthCells >= n[t]
  )
    return denied("Unknown", "ProfileScope");
  const from = p.gate - p.direction * p.outsideCells,
    end = p.gate + p.direction * p.insideCells;
  if (Math.min(from, end) < 0 || Math.max(from, end) > n[a])
    return denied("Unknown", "ProfileScope");
  const station = (i: number) => (p.direction === 1 ? p.gate + i : p.gate - 1 - i);
  const material = (i: number, y: number, v: number) =>
    a === 0
      ? decoded.occupied[cellIndex(n, station(i), y, v)] === 1
      : decoded.occupied[cellIndex(n, v, y, station(i))] === 1;
  let minCover = n[1];
  for (let i = -p.outsideCells; i < p.insideCells; i++)
    for (let v = p.acrossMin; v < p.acrossMin + p.widthCells; v++) {
      // A ray or graph edge is insufficient: every cell under the swept strip must carry the floor,
      // and the entire finite body-height cross-section must remain empty, including the threshold.
      if (!material(i, p.floor - 1, v)) return denied("Rejected", "Floor");
      for (let y = p.floor; y < p.floor + p.headroomCells; y++)
        if (material(i, y, v)) return denied("Rejected", "Blocked");
      let first = p.floor + p.headroomCells;
      while (first < n[1] && !material(i, first, v)) first++;
      if (i < 0) {
        if (first < n[1]) return denied("Rejected", "Exterior");
      } else {
        if (first === n[1]) return denied("Rejected", "Cover");
        if (i === 0 && first !== p.floor + p.headroomCells) return denied("Rejected", "Rim");
        let roof = first;
        while (roof < n[1] && material(i, roof, v)) roof++;
        minCover = Math.min(minCover, roof - first);
      }
    }
  // Actual jambs and lintel surround, but do not cap, the profile at the shared gate plane.
  for (const v of [p.acrossMin - 1, p.acrossMin + p.widthCells])
    for (let y = p.floor; y < p.floor + p.headroomCells; y++)
      if (!material(0, y, v) || material(-1, y, v)) return denied("Rejected", "Rim");
  return {
    kind: "Verified",
    frame: q.frame,
    sourcePin: q.sourcePin,
    portalPlaneMm: q.originMm[a] + p.gate * q.cellMm,
    lengthMm: (p.insideCells + p.outsideCells) * q.cellMm,
    clearWidthMm: p.widthCells * q.cellMm,
    headroomMm: p.headroomCells * q.cellMm,
    floorMm: q.originMm[1] + p.floor * q.cellMm,
    minCoverMm: minCover * q.cellMm,
    boundaryFaces: decoded.faces,
  };
}

/** @param q - Writer-supplied immutable grant; never derive it from the materializer's claimed AABB.
 * @param passage - Cardinal entrance and demanded clearance. @param candidate - Detached visible and
 * native-contact meshes after generation or transfer. @param options - Work ceiling and telemetry.
 * @returns Measured aperture only after both streams are decoded and compared with the actual grant;
 * a sealed native collider cannot borrow visual clearance, and stale output grants no mutation. */
export function verifyTerrainPortal(
  q: SubtractiveVolume,
  passage: TerrainPortal,
  candidate: Partial<VolumeSurface> | undefined,
  options: VolumeOptions = {},
): PortalVerification {
  return observed(options, "nature.volume.verify_portal", () => {
    const field = readField(q, options);
    if (field.kind !== "Field") return field;
    if (
      !candidate ||
      candidate.frame !== q.frame ||
      candidate.version !== subtractiveVolumeVersion ||
      candidate.sourcePin !== q.sourcePin
    )
      return denied("Rejected", "Provenance");
    const g = candidate.geometry,
      c = candidate.collision;
    if (!renderBindings(g)) return denied("Rejected", "RenderBoundary");
    if (!c) return denied("Rejected", "ContactBoundary");
    const rendered = readVolume(q, g, field, g.normals);
    if (typeof rendered === "string")
      return denied(
        rendered === "Budget" ? "BudgetExceeded" : "Rejected",
        rendered === "Budget" ? "Budget" : "RenderBoundary",
      );
    options.signal?.throwIfAborted();
    const solid = readVolume(q, c, field);
    if (typeof solid === "string")
      return denied(
        solid === "Budget" ? "BudgetExceeded" : "Rejected",
        solid === "Budget" ? "Budget" : "ContactBoundary",
      );
    // Both oriented solids already had to match the same immutable V1 cell grant. All topology and
    // route conclusions below are read from reconstructed geometry, not from recipe bounds or IDs.
    return measure(q, passage, solid);
  });
}
/** @param g - Possibly absent detached material stream. @returns Whether one stable rock slot and
 * physical triplanar mapping cover every triangle; coordinates and winding are separately decoded. */
function renderBindings(g: Partial<GeometryBatch> | undefined): g is GeometryBatch {
  const s = g?.surfaces?.[0];
  return Boolean(
    g &&
      g.id === "rock-boundary" &&
      g.normals instanceof Float32Array &&
      g.mapping?.kind === "triplanar" &&
      g.mapping.metresPerUnit === 1 &&
      g.surfaces?.length === 1 &&
      s?.slot === "rock" &&
      s.firstIndex === 0 &&
      s.indexCount === g.indices?.length,
  );
}
