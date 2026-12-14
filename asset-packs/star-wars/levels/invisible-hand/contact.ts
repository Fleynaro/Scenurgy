import {
  applyPose,
  composePoses,
  type AssetConstruction,
  type AttachmentPort,
  type LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

const faces = [
  [0, 2, 3, 1],
  [4, 5, 7, 6],
  [0, 4, 6, 2],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 6, 7, 3],
] as const;
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/** Build a local pose index without assuming a producer publishes parents
 * before children. Each composed frame is visited once. */
export function framesFor(c: AssetConstruction) {
  const parts = new Map(c.parts.map((p) => [p.id, p]));
  const result = new Map<string, LocalPose>(),
    pending = new Set<string>();
  const seek = (id: string): LocalPose => {
    const existing = result.get(id);
    if (existing) return existing;
    const part = parts.get(id as (typeof c.parts)[number]["id"]);
    if (!part || pending.has(id) || pending.size >= 128)
      throw RangeError("Unresolved static asset part: " + id);
    pending.add(id);
    const full = part.parent === undefined ? part.pose : composePoses(seek(part.parent), part.pose);
    pending.delete(id);
    result.set(id, full);
    return full;
  };
  return seek;
}

/** @param c - Independent child construction. @param port - Declared
 * part-local port. @returns Its resolved module-space frame, before moving
 * the whole asset. A capsule origin is not necessarily at the deck mount. */
export function modulePort(
  c: AssetConstruction,
  port: AttachmentPort,
  frame = framesFor(c),
): AttachmentPort {
  return { ...port, pose: composePoses(frame(port.part), port.pose) };
}

/** @param c - Independent installed model with advertised box recipes.
 * @returns A triangle query stream of those exact collision proxies, not
 * a bounding box of the whole asset and not a surrogate optical mesh.
 * Non-box provider recipes must supply their own contact stream. */
export function boxContact(c: AssetConstruction): Float32Array {
  const solids = c.colliders.filter((x) => x.response === "solid");
  const seek = framesFor(c),
    out = new Float32Array(solids.length * 108);
  let i = 0;
  for (const collider of c.colliders) {
    if (collider.response !== "solid") continue;
    if (
      collider.shape.kind !== "box" ||
      collider.shape.size.some((v) => !Number.isFinite(v) || v <= 0)
    )
      throw RangeError("Non-box or degenerate contact must be supplied by its asset provider");
    const [w, h, d] = collider.shape.size;
    const pose = composePoses(seek(collider.part), collider.pose);
    // The binary vertex index selects high/low X, Y and Z. Each edge is
    // expressed in the collider's box frame before applying its part hierarchy.
    const v = Array.from({ length: 8 }, (_, j) =>
      applyPose(
        [(j & 1 ? 0.5 : -0.5) * w, (j & 2 ? 0.5 : -0.5) * h, (j & 4 ? 0.5 : -0.5) * d],
        pose,
      ),
    );
    for (const [a, b, c, d] of faces)
      for (const index of [a, b, c, a, c, d]) {
        const point = v[index];
        if (!point || !point.every(Number.isFinite))
          throw RangeError("Invalid static contact point");
        out.set(point, i);
        i += 3;
      }
  }
  return out;
}

/** Check a floor bearing against actual horizontal contact triangles. A
 * paint tile, rendered deck decal or invisible berth marker is not support. */
export function hasFloorContact(floor: Float32Array, at: Vec3) {
  if (!at.every(Number.isFinite) || floor.length % 9 !== 0) return false;
  const [x, y, z] = at,
    error = 1e-4;
  for (let i = 0; i < floor.length; i += 9) {
    const ax = floor[i] ?? NaN,
      az = floor[i + 2] ?? NaN;
    if ([1, 4, 7].some((offset) => Math.abs((floor[i + offset] ?? NaN) - y) > error)) continue;
    const bx = (floor[i + 3] ?? NaN) - ax,
      bz = (floor[i + 5] ?? NaN) - az,
      cx = (floor[i + 6] ?? NaN) - ax,
      cz = (floor[i + 8] ?? NaN) - az;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-10) continue;
    const u = ((x - ax) * cz - (z - az) * cx) / det,
      v = (bx * (z - az) - bz * (x - ax)) / det;
    if (u >= -error && v >= -error && u + v <= 1 + error) return true;
  }
  return false;
}

/** @param floor - Actual source deck contact, in room coordinates.
 * @param c - Placed asset's construction, still expressed locally.
 * @param parent - Rigid asset placement. @returns Number of attested source
 * supports. A source with no support declarations still needs a floor datum. */
export function attestFloor(floor: Float32Array, c: AssetConstruction, parent: LocalPose = origin) {
  const seek = framesFor(c);
  const feet = c.supports.filter((s) => s.mode === "requiresSupport");
  if (!feet.length && !hasFloorContact(floor, parent.position))
    throw RangeError("Asset datum has no physical platform");
  for (const foot of feet) {
    const pose = composePoses(parent, composePoses(seek(foot.part), foot.pose));
    if (!hasFloorContact(floor, pose.position))
      throw RangeError("Unsupported asset foot " + foot.id);
  }
  return feet.length;
}
