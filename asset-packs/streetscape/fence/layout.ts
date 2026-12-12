import { decodeStrictJson } from "@scenurgy/contracts";
import { add, type V } from "../construction/frame";

/** Freehand control points are in *asset* metres, not geographic coordinates.
 * @param point - Untrusted JSON triple. @returns Bounded metre coordinates. */
function station(point: unknown): V {
  if (
    !Array.isArray(point) ||
    point.length !== 3 ||
    point.some((v) => typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 32)
  )
    throw RangeError("Post must be a finite local XYZ point within 32 m");
  return [Number(point[0]), Number(point[1]), Number(point[2])];
}
/** @param json - Optional explicit local survey, e.g. points measured at
 * curbMount(...).position after subtracting a common World translation.
 * @param bays - Regular spans if no survey. @param span - Horizontal pitch.
 * @param rise - Vertical increment per regular bay. @param corner - Single
 * turn in degrees halfway along the automatic run, from +X toward +Z.
 * @returns A bounded list of distinct consecutive post feet. Each joint is
 * owned once, not twice by the neighbours. No terrain is silently sampled. */
export function layout(
  json: string,
  bays: number,
  span: number,
  rise: number,
  corner: number,
): V[] {
  const raw = decodeStrictJson(json, {
    maxBytes: 2048,
    maxArrayItems: 18,
    maxNodes: 80,
    maxDepth: 3,
    maxObjectFields: 1,
  });
  if (!Array.isArray(raw) || raw.length === 1 || raw.length > 6)
    throw RangeError("Survey needs two to six post points or []");
  const list: V[] = raw.map(station);
  if (!list.length) {
    let p: V = [(-span * bays) / 2, 0, 0];
    list.push(p);
    for (let i = 0; i < bays; i++) {
      const yaw = i < Math.ceil(bays / 2) ? 0 : (corner * Math.PI) / 180;
      p = add(p, [span * Math.cos(yaw), rise, span * Math.sin(yaw)]);
      list.push(p);
    }
  }
  for (let i = 1; i < list.length; i++) {
    const a = list[i - 1],
      b = list[i];
    if (!a || !b) throw RangeError("Missing post");
    const d = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (d < 1 - 1e-8 || d > 4 + 1e-8 || Math.abs(b[1] - a[1]) > 0.35 * d + 1e-8)
      throw RangeError("Fence span requires 1–4 m spacing and at most 35% grade");
    // Reject folded-back neighbours and posts sitting on one another. A
    // general collision/land reservation decision still belongs to the host.
    for (let j = 0; j < i - 1; j++) {
      const p = list[j];
      if (!p) throw RangeError("Missing survey station");
      if (Math.hypot(p[0] - b[0], p[2] - b[2]) < 0.55) throw RangeError("Overlapping fence posts");
    }
  }
  return list;
}
