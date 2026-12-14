import type { VoidContour } from "@scenurgy/nature-pack";
import { sweep } from "../karst-sweep";
import { mix, type Stock, type SitePoint } from "../stream";
import type { DescentRoute } from "./route";

type Edge = readonly SitePoint[];

/** @param g - Shared contour, with +Z facing the acquired portal.
 * @param p - Its exact imported triples. @param floor - Required shelf Y.
 * @returns The actual exposed end loop split at its two toe points. Only
 * the clipped throat plane may intersect the outer lattice boundary.
 * Skipping even a short crossing edge leaves an unwelded cap at some LOD. */
function opening(g: VoidContour, p: Edge, floor: number) {
  const next = new Map<number, number>();
  const corner = (i: number) => {
    const v = p[i];
    if (!v) throw Error("Missing cut corner");
    return v;
  };
  const t = g.indices;
  for (let i = 0; i < t.length; i += 3)
    for (let k = 0; k < 3; k++) {
      const u = Number(t[i + k]),
        v = Number(t[i + ((k + 1) % 3)]);
      if (corner(u)[2] !== -3 || corner(v)[2] !== -3) continue;
      if (next.has(u)) throw Error("Branched entrance rim");
      next.set(u, v);
    }
  const feet = [...next.keys()]
    .filter((i) => Math.abs(corner(i)[1] - floor) < 0.002)
    .sort((a, b) => corner(b)[0] - corner(a)[0]);
  const right = feet[0],
    left = feet.at(-1);
  if (
    right === undefined ||
    left === undefined ||
    corner(right)[0] < 0.51 ||
    corner(left)[0] > -0.51
  )
    throw Error("No clear sole at the throat");
  const ring: SitePoint[] = [];
  let index = right,
    at = -1;
  while (next.has(index)) {
    if (index === left) at = ring.length;
    ring.push(corner(index));
    const v = next.get(index);
    next.delete(index);
    index = Number(v);
  }
  if (next.size || index !== right || at < 1) throw Error("Unclosed throat");
  return { arch: ring.slice(0, at + 1), sole: [corner(right), ...ring.slice(at).reverse()] };
}

/** @param plane - Measured oriented section. @param s - Stock writer.
 * @param ring - Open portal end, already expressed in owner space.
 * @param g - One requested lattice representation. @param phase -
 * Spatial mineral phase in radians, shared at every detail level.
 * Classify before tinting. Group by semantic use so a rugged slope
 * doesn't generate thousands of alternating part ranges in a worker. */
export function joinDescent(
  plane: DescentRoute,
  s: Stock,
  ring: Edge,
  g: VoidContour,
  phase: number,
  apron?: Stock,
) {
  const position: SitePoint[] = [],
    shade: SitePoint[] = [];
  for (let k = 0; k < g.positions.length; k += 3) {
    const x = Number(g.normals[k]),
      z = Number(g.normals[k + 2]);
    position.push([Number(g.positions[k]), Number(g.positions[k + 1]), Number(g.positions[k + 2])]);
    shade.push([s.cos * x + s.sin * z, Number(g.normals[k + 1]), -s.sin * x + s.cos * z]);
  }
  const { arch, sole } = opening(g, position, plane.high);
  const right = ring[0],
    left = ring.at(-1);
  if (!right || !left || right[0] < left[0] || Math.abs(right[1] - plane.high) > 0.00001)
    throw Error("Open collar");
  sweep([right, left], sole, (a, b, c) => {
    (apron ?? s).face("lip:floor", "earth", 0x6f5b44, a, b, c);
  });
  sweep(ring, arch, (a, b, c) => {
    (apron ?? s).face("lip:vault", "stone", 0x5e544a, a, c, b);
  });

  /** @param i - Actual crossed lattice edge ID. @returns The required vertex. */
  function p(i: number) {
    const v = position[i];
    if (!v) throw Error("Missing cut corner");
    return v;
  }
  const groups = new Map<string, number[]>();
  for (let i = 0; i < g.indices.length; i += 3) {
    const a = p(Number(g.indices[i])),
      b = p(Number(g.indices[i + 1])),
      c = p(Number(g.indices[i + 2]));
    const x = (a[0] + b[0] + c[0]) / 3,
      y = (a[1] + b[1] + c[1]) / 3,
      z = (a[2] + b[2] + c[2]) / 3;
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vy = c[1] - a[1],
      vz = c[2] - a[2];
    const ny = uz * vx - ux * vz,
      up = ny / Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx);
    let closest = Infinity,
      stage = 0;
    for (let j = 1; j < plane.route.length; j++) {
      const first = plane.route[j - 1],
        last = plane.route[j];
      if (!first || !last) throw Error("Unresolved decline");
      const dx = last[0] - first[0],
        dz = last[2] - first[2];
      const t = Math.max(
        0,
        Math.min(1, ((x - first[0]) * dx + (z - first[2]) * dz) / (dx * dx + dz * dz)),
      );
      const distance =
        (x - first[0] - dx * t) ** 2 +
        (z - first[2] - dz * t) ** 2 +
        (y - first[1] - (last[1] - first[1]) * t - 1.15) ** 2;
      if (distance < closest) {
        closest = distance;
        stage = Math.max(0, Math.floor((j - 2) / 3));
      }
    }
    const part =
      up > 0.75
        ? "floor"
        : up < -0.48
          ? "vault"
          : stage === 3 && x * plane.side < -0.5
            ? "endwall"
            : "wall";
    const slot = "descent:" + String(stage) + ":" + part;
    let ids = groups.get(slot);
    if (!ids) groups.set(slot, (ids = []));
    ids.push(i);
  }
  /** @param v - Owner-local metre point. @param earth - Actual wearing bed.
   * @returns One sRGB swatch per welded corner. Layer colour and inclusions
   * belong to rock space, not the grid, LOD, individual face or ordinal. */
  const tint = (v: SitePoint, earth: boolean, index: number) => {
    const [x, y, z] = v;
    const fold = 0.41 * Math.sin(0.69 * x + 0.25 * z + phase);
    const bed =
      0.54 +
      0.21 * Math.sin(0.7 * z + 2.2 * y + fold) +
      0.13 * Math.cos(0.81 * x - 1.66 * z + phase) +
      0.1 * Math.cos(7.6 * y + 0.7 * x + fold);
    if (!apron) return earth ? mix(0x4c3c31, 0x93765a, bed) : mix(0x433e37, 0x8d7966, bed);
    // A slope threshold classifies a triangle, not its pigment. Carry
    // the same deposition across the toe at a welded corner even when
    // adjacent faces have different support roles and material patches.
    const up = shade[index]?.[1];
    if (up === undefined) throw Error("Missing deposition normal");
    const w = Math.min(1, Math.max(0, (up - 0.37) / 0.56));
    return mix(mix(0x433e37, 0x8d7966, bed), mix(0x4c3c31, 0x93765a, bed), w * w * (3 - 2 * w));
  };
  for (const [slot, entries] of groups) {
    const earth = slot.endsWith(":floor");
    for (const i of entries) {
      const ids = [Number(g.indices[i]), Number(g.indices[i + 1]), Number(g.indices[i + 2])];
      const pts = ids.map(p);
      s.mesh.face(
        s.owner,
        slot,
        earth ? "earth" : "stone",
        0,
        pts.map((v) => s.point(v)),
        ids.map((j) => {
          const n = shade[j];
          if (!n) throw Error("Missing normal");
          return n;
        }),
        ids.map((j) => tint(p(j), earth, j)),
      );
    }
  }
}
