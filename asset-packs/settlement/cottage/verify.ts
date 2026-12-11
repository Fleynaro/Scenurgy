import { cottageCounts } from "./builder";
import type { CottageShellOptions, CottageShellRequest, CottageShellVerification } from "./profile";
import { checkAnchor, cottageShellProfile, cottageShellVersion } from "./profile";
import { prismRecord as record, readPrismStream } from "../geometry/prism-stream";
import type { SolidReadback } from "./readback";

interface Aperture {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}
/** @param solid - Recovered physical prism. @param opening - Measured clear cross-section in local mm.
 * @returns True if their open YZ interiors intersect (boundary contact with floor, jambs or lintel is legal).
 * The separating axes for two convex polygons are the edge normals of both. All projections are exact
 * bounded integer products; a door blocked only near a corner cannot escape a centre-ray test here. */
function cutsSection(solid: SolidReadback, opening: Aperture): boolean {
  const r = solid.ring,
    axes: [number, number][] = [
      [1, 0],
      [0, 1],
    ],
    corners = [
      [opening.left, opening.bottom],
      [opening.right, opening.bottom],
      [opening.right, opening.top],
      [opening.left, opening.top],
    ] as const;
  for (const [i, p] of r.entries()) {
    const q = r[(i + 1) % r.length];
    if (!q) return true;
    axes.push([p[1] - q[1], q[0] - p[0]]);
  }
  for (const [nz, ny] of axes) {
    const a = r.map(([z, y]) => nz * z + ny * y),
      b = corners.map(([z, y]) => nz * z + ny * y);
    if (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a)) return false;
  }
  return true;
}
/** @param solids - Actual checked solids from one representation. @returns Measured width and height
 * only if there is an uninterrupted full-width floor and the entire swept opening remains empty. */
function measureEntry(
  solids: Map<string, SolidReadback>,
): Extract<CottageShellVerification, { kind: "Verified" }> | undefined {
  const south = solids.get("jamb-south"),
    north = solids.get("jamb-north"),
    head = solids.get("door-head"),
    floor = solids.get("floor");
  if (!south || !north || !head || !floor) return;
  const o = {
    left: Math.max(...south.ring.map((p) => p[0])),
    right: Math.min(...north.ring.map((p) => p[0])),
    bottom: Math.max(...floor.ring.map((p) => p[1])),
    top: Math.min(...head.ring.map((p) => p[1])),
  };
  const depth = cottageShellProfile.entryProofReachMm;
  if (
    o.left !== -o.right ||
    o.left >= 0 ||
    o.bottom !== 0 ||
    o.top <= o.bottom ||
    floor.x0 !== 0 ||
    floor.x1 < depth ||
    Math.min(...floor.ring.map((p) => p[0])) > o.left ||
    Math.max(...floor.ring.map((p) => p[0])) < o.right
  )
    return;
  // The roof overhang belongs to the shell even on the outside of its west wall. Surveyed
  // outdoor support is the approach's responsibility; the shell must not intrude above that support.
  for (const s of solids.values())
    if (s.x0 < depth && s.x1 > -cottageShellProfile.roofOverhangMm && cutsSection(s, o)) return;
  return {
    kind: "Verified",
    clearWidthMm: o.right - o.left,
    clearHeightMm: o.top - o.bottom,
    interiorReachMm: depth,
  };
}
/** Verify the final CPU render AND collision topology. No center rays, no label-only doorway, no
 * tolerance on placement. This certificate ends 1m inside the threshold; exterior support/joins and
 * runtime native physics readiness have separate owners.
 * @param request - Independently authorized frame and threshold. @param shell - Untrusted actual candidate.
 * @param options - Optional aggregate parent observation. @returns A measured finite reference witness
 * or a rejection of this candidate only, never a claim that no house design could work. */
export function verifyCottageShell(
  request: CottageShellRequest,
  shell: unknown,
  options: CottageShellOptions = {},
): CottageShellVerification {
  let span: ReturnType<NonNullable<CottageShellOptions["observe"]>> | undefined;
  try {
    span = options.observe?.("settlement.cottage.verify");
  } catch {
    /* isolated exporter */
  }
  let result: CottageShellVerification = { kind: "Rejected", reason: "Provenance" };
  try {
    checkAnchor(request);
    if (!record(shell) || shell.version !== cottageShellVersion || shell.frame !== request.frame)
      return result;
    const visible = readPrismStream(
      shell,
      true,
      request,
      cottageShellProfile.solids,
      cottageCounts,
      "cottage",
    );
    if (!visible) return (result = { kind: "Rejected", reason: "RenderShell" });
    const contact = readPrismStream(
      shell,
      false,
      request,
      cottageShellProfile.solids,
      cottageCounts,
      "cottage",
    );
    if (!contact) return (result = { kind: "Rejected", reason: "ContactShell" });
    const a = measureEntry(visible),
      b = measureEntry(contact);
    if (!a || !b || a.clearHeightMm !== b.clearHeightMm || a.clearWidthMm !== b.clearWidthMm)
      return (result = { kind: "Rejected", reason: "EntryVolume" });
    return (result = a);
  } finally {
    try {
      span?.finish(
        result.kind === "Verified" ? "ok" : "error",
        result.kind === "Verified" ? "Verified" : result.reason,
        result.kind === "Verified"
          ? {
              "scenurgy.cottage.clear_width_mm": result.clearWidthMm,
              "scenurgy.cottage.clear_height_mm": result.clearHeightMm,
            }
          : {},
      );
    } catch {
      /* telemetry cannot certify a house */
    }
  }
}
