import {
  sitePose,
  type SiteGeometry,
  type SitePlacement,
  type SitePoint,
} from "@scenurgy/settlement-pack";
import { Ray } from "@babylonjs/core/Culling/ray";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";

type Face = { p: Vector3; q: Vector3; r: Vector3; part: string };
type Edge = [number, number];

/** @param mesh - Actual retained worker packets, not a rebuilt isolated cave.
 * @param role - Cold pose in the whole terrain frame. @param route - Measured
 * waypoints; every interval is checked below, not just the waypoints.
 * @returns The narrowest measured ray pair and largest deviation from grade.
 * Demand two complete, oppositely wound chains on each of four sides.
 * A coarse edge may face several finer ones, but no visible or physical gap,
 * overlap, non-level contact or duplicated ground triangle can pass. */
export function throughRim(mesh: SiteGeometry, role: SitePlacement, route: readonly SitePoint[]) {
  const { cellSize, size } = mesh.coverage,
    pose = sitePose(role, cellSize);
  const mid = (size * cellSize) / 2,
    a = (pose.turn * Math.PI) / 2,
    sin = Math.round(Math.sin(a)),
    cos = Math.round(Math.cos(a));
  const originX = pose.x - mid,
    originZ = pose.z - mid;
  const owned: Face[] = [];
  const width = ((role.width - 1) * cellSize) / 2,
    depth = ((role.depth - 1) * cellSize) / 2;
  const seams = (
    [
      ["x", width, "z", depth],
      ["x", -width, "z", depth],
      ["z", depth, "x", width],
      ["z", -depth, "x", width],
    ] as const
  ).map(([axis, start, key, reach]) => ({
    axis,
    start,
    key,
    reach,
    inner: [] as Edge[],
    outer: [] as Edge[],
  }));
  const eps = 0.00002;
  for (const b of mesh.batches) {
    const get = (i: number) => {
      const k = Number(b.indices[i]) * 3;
      const dx = Number(b.positions[k]) - originX,
        dz = Number(b.positions[k + 2]) - originZ;
      return new Vector3(
        dx * cos - dz * sin,
        Number(b.positions[k + 1]) - Math.fround(role.y),
        dz * cos + dx * sin,
      );
    };
    for (const range of b.parts) {
      const own = range.owner === role.id;
      if (!own && !(range.owner === null && ["ground", "bank"].includes(range.part))) continue;
      for (let k = 3 * range.firstFace; k < 3 * (range.firstFace + range.faceCount); k += 3) {
        const p = get(k),
          q = get(k + 1),
          r = get(k + 2);
        if (own) owned.push({ p, q, r, part: range.part });
        for (const [first, last] of [
          [p, q],
          [q, r],
          [r, p],
        ] as const) {
          if (first.y !== 0 || last.y !== 0) continue;
          for (const s of seams)
            if (
              Math.abs(first[s.axis] - s.start) < eps &&
              Math.abs(last[s.axis] - s.start) < eps &&
              Math.max(Math.abs(first[s.key]), Math.abs(last[s.key])) <= s.reach + eps
            ) {
              (own ? s.inner : s.outer).push([first[s.key], last[s.key]]);
            }
        }
      }
    }
  }
  let edges = 0;
  for (const { inner, outer, axis, start, reach } of seams) {
    const chain = (pieces: Edge[]) => {
      const sign = Math.sign(Number(pieces[0]?.[1]) - Number(pieces[0]?.[0]));
      pieces.sort(([a], [b]) => sign * (a - b));
      let pos = -reach * sign;
      for (const [from, to] of pieces) {
        if (Math.abs(from - pos) > eps || sign * (to - from) <= 0)
          throw Error("Disjoint ordered rim");
        pos = to;
      }
      if (!sign || Math.abs(pos - sign * reach) > eps)
        throw Error("Incomplete rim " + JSON.stringify({ axis, start, reach, inner, outer }));
      edges += pieces.length;
      return sign;
    };
    if (chain(inner) === chain(outer)) throw Error("Overlapping rim");
  }
  let gap = Infinity,
    delta = 0;
  for (let j = 1; j < route.length; j++) {
    const a = route[j - 1],
      b = route[j];
    if (!a || !b) throw Error("Lost measured route");
    const steps = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.09);
    for (let k = 0; k < steps; k++) {
      const u = (k + 0.5) / steps,
        x = a[0] + u * (b[0] - a[0]),
        z = a[2] + u * (b[2] - a[2]),
        y = a[1] + u * (b[1] - a[1]);
      const eye = new Vector3(x, y + 0.9, z);
      const up = new Ray(eye, Vector3.Up(), 12, 1e-6);
      const down = new Ray(eye, Vector3.Down(), 12, 1e-6);
      let floor = "",
        roof = "";
      for (const { p, q, r, part } of owned) {
        if (
          z < Math.min(p.z, q.z, r.z) ||
          z > Math.max(p.z, q.z, r.z) ||
          x < Math.min(p.x, q.x, r.x) ||
          x > Math.max(p.x, q.x, r.x)
        )
          continue;
        const low = down.intersectsTriangle(p, q, r);
        if (low && low.distance > 0 && low.distance < down.length) {
          down.length = low.distance;
          floor = part;
        }
        const high = up.intersectsTriangle(p, q, r);
        if (high && high.distance > 0 && high.distance < up.length) {
          up.length = high.distance;
          roof = part;
        }
      }
      if (!floor.endsWith(":floor")) throw Error("Missing underfoot claim");
      if (
        j >= 3 &&
        j <= route.length - 4 &&
        (floor !== "traverse:floor" || roof !== "traverse:vault")
      )
        throw Error("Missing traverse claim");
      if ((j === route.length - 1 || (j === 1 && u < 0.75)) && roof) throw Error("Blocked exit");
      delta = Math.max(delta, Math.abs(down.length - 0.9));
      gap = Math.min(gap, up.length + down.length);
    }
  }
  return { gap, delta, edges, count: owned.length };
}
