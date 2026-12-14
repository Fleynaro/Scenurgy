import type { GeometryBatch } from "@scenurgy/asset-sdk";
import { denied, readField, subtractiveVolumeVersion } from "./contract";
import type { SubtractiveVolume, VolumeWork, VolumeRefusal, VolumeSurface } from "./contract";
import { readVolume } from "./readback";
import type { DecodedVolume } from "./readback";

/** Rebuild both solids against one immutable grant before making *any* topological claim.
 * @param q - Complete bounded substrate and authorized changes in its original frame.
 * @param candidate - Detached visual and native-contact triangle streams; labels do not imply shape.
 * @param options - Face budget and cancellation; callers own the operation span.
 * @returns The measured contact occupancy, or the original stream-specific failure. */
export function readBoundaries(
  q: SubtractiveVolume,
  candidate: Partial<VolumeSurface> | undefined,
  options: VolumeWork,
): DecodedVolume | VolumeRefusal {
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
  return solid;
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
