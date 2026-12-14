import type { XZ, XYZ } from "@scenurgy/generation-pack";
import type { DriveGround, GroundBlock } from "./contact";
import type { SurfaceGrid } from "./surface";
import { contactReach } from "./physics-contract";

type Site = XZ & { yaw: number };

/** @param at - Candidate pose. @param b - Nearby box.
 * @param w - Lateral half clearance. @param l - Longitudinal half clearance.
 * @returns True on intersection along both pairs of local axes. Merely
 * checking the centre would let a long chassis clip a kerbside lamp. */
function overlap(at: Site, b: GroundBlock, w: number, l: number) {
  const dx = b.x - at.x,
    dz = b.z - at.z;
  const c = Math.abs(Math.cos(b.yaw - at.yaw)),
    s = Math.abs(Math.sin(b.yaw - at.yaw));
  const right = (yaw: number) => Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw));
  const along = (yaw: number) => Math.abs(dz * Math.cos(yaw) + dx * Math.sin(yaw));
  return (
    right(at.yaw) <= w + b.halfWidth * c + b.halfLength * s &&
    along(at.yaw) <= l + b.halfLength * c + b.halfWidth * s &&
    right(b.yaw) <= b.halfWidth + w * c + l * s &&
    along(b.yaw) <= b.halfLength + l * c + w * s
  );
}

/** @param ground - Committed query methods.
 * @param at - Candidate on the actual stamped world. @param w - Half width.
 * @param l - Half length. @param h - Roof clearance. @param lane - Require road across the entire vehicle.
 * @returns Dry centre with its sampled height only if the footprint and
 * a short lead-in are free. This is an admission test, not pathfinding. */
function clear(ground: DriveGround, at: Site, w: number, l: number, h: number, lane: boolean) {
  const { x, z, yaw } = at;
  // A road-centre candidate near the lease edge can fit the tyres but
  // immediately freeze on the first conservative hull query.
  if (
    ground.covers &&
    !ground.covers(x, z, contactReach({ halfLength: l, halfWidth: w, height: h }))
  )
    return;
  const p = ground.sample(x, z);
  if (!p || p.ny < 0.975 || (lane ? p.kind !== "road" : p.kind === "walk")) return;
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  const clearance = { blocked: false };
  ground.nearby(x, z, Math.hypot(w + 0.25, l + 1), (b) => {
    if (b.yMax > p.y + 0.02 && b.yMin < p.y + h && overlap(at, b, w + 0.25, l + 1))
      clearance.blocked = true;
  });
  if (clearance.blocked) return;
  // Check both ends, axle lines and centre against one support plane.
  // The extra metre in front prevents starting at a water/window boundary.
  for (const forward of [-l, -l * 0.6, 0, l * 0.6, l, l + 1])
    for (const right of [-w, 0, w]) {
      const dx = right * c + forward * s,
        dz = forward * c - right * s;
      const expected = p.y - (dx * p.nx + dz * p.nz) / p.ny;
      const q = ground.sample(x + dx, z + dz, expected);
      if (!q || q.ny < 0.95 || (lane && q.kind !== "road") || Math.abs(q.y - expected) > 0.115)
        return;
    }
  return { x, z, y: p.y, yaw };
}

/** @param ground - Committed native query. @param grid - Same lease's indexed travel arms.
 * @param w - Vehicle half width. @param l - Vehicle half length.
 * @param requested - Preferred absolute XZ, otherwise the middle of the active page.
 * @param height - Actual installed clearance, metres. Default only for shape-less queries.
 * @returns A fresh support pose or undefined. Never invent a floor at sea level. */
export function pickSpawn(
  ground: DriveGround,
  grid: SurfaceGrid,
  w: number,
  l: number,
  requested?: XZ,
  height = 2.5,
): (XYZ & { yaw: number }) | undefined {
  const { min, max } = grid.bounds;
  const origin = requested ?? { x: (min.x + max.x) / 2, z: (min.z + max.z) / 2 };
  if (
    !(
      w > 0 &&
      l > 0 &&
      height > 0 &&
      Number.isFinite(height) &&
      origin.x >= min.x &&
      origin.x < max.x &&
      origin.z >= min.z &&
      origin.z < max.z
    )
  )
    return;
  // Shortlisting is done only on launch/reset. Lanes are generated in
  // stable owner order. Distances are absolute (not camera-relative).
  const dist = (v: XZ) => (v.x - origin.x) ** 2 + (v.z - origin.z) ** 2;
  const lanes = grid.lanes.slice().sort((a, b) => dist(a) - dist(b));
  for (const candidate of lanes.slice(0, 256)) {
    const valid = clear(ground, candidate, w, l, height, true);
    if (valid) return valid;
  }
  // A forest or field doesn't need a road. Search expanding square shells,
  // then coarsen the pitch for a distant clearing. Bound even all-water maps.
  const search = (x: number, z: number) => {
    for (const yaw of [0, Math.PI / 2]) {
      const valid = clear(ground, { x, z, yaw }, w, l, height, false);
      if (valid) return valid;
    }
    return;
  };
  const center = search(origin.x, origin.z);
  if (center) return center;
  const span = max.x - min.x;
  for (let n = 1; n <= 24; n++) {
    const step = n <= 8 ? 3 : span / 48;
    const ring = n <= 8 ? n * 3 : 24 + ((n - 8) * (span / 2 - 24)) / 16;
    for (let u = -ring; u < ring; u += step) {
      const result =
        search(origin.x + u, origin.z - ring) ??
        search(origin.x - u, origin.z + ring) ??
        search(origin.x - ring, origin.z - u) ??
        search(origin.x + ring, origin.z + u);
      if (result) return result;
    }
  }
  return;
}
