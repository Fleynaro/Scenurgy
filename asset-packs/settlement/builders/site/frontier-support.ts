import { directions } from "../../site/lattice";
import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import type { Cell } from "../../site/model";
import { roadSection, roadSurface } from "../../site/road-profile";
import { siteSurfaceBehavior, type SiteGeometry } from "./index";

/** A dry V1 crossing has two half-arms split at the centreline. Each
 * projected arm has six corners and two independent panel witnesses. */
interface Arm {
  readonly x: Float32Array;
  readonly z: Float32Array;
  readonly y: number;
  readonly masks: Uint8Array;
}

/** Decode the V1 cardinal projection at exactly six demanded corners. A
 * half-turn can leave sin(pi) * u at a nominal zero or tip a nonzero value
 * exactly at a Float32 midpoint. Preserve the arithmetic order of that local
 * storage frame; there is no tolerance band into which a real notch can fit.
 * Do not rebuild the landscape, infer the pitch from faces or modify vertices. */
function arm(
  x: number,
  z: number,
  dx: number,
  dz: number,
  y: number,
  pitch: number,
  half: number,
): Arm {
  const angle = dx ? (dx * Math.PI) / 2 : dz < 0 ? Math.PI : 0;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const xs = new Float32Array(6),
    zs = new Float32Array(6);
  for (let i = 0; i < 6; i++) {
    // Columns: left rim, centre, right rim. Rows: hub edge, survey cut.
    const u = ((i % 3) - 1) * half,
      v = i < 3 ? half : pitch / 2;
    xs[i] = x + u * cos + v * sin;
    zs[i] = z - u * sin + v * cos;
  }
  return { x: xs, z: zs, y, masks: new Uint8Array(2) };
}

function corner(c: Arm, p: Float32Array, k: number): number {
  for (let i = 0; i < 6; i++) if (c.x[i] === p[k] && c.z[i] === p[k + 2]) return i;
  return -1;
}

/** Use ordinals only after exact readback in the same projected arm.
 * The cardinal transform preserves winding. Even at maximum pitch the
 * block-local Float32 error (< 4 micrometres) is tiny compared with the
 * narrowest legal panel dimension (> 0.16 m at one-metre pitch). */
function observe(c: Arm, p: Float32Array, a: number, b: number, d: number) {
  if (p[a + 1] !== c.y || p[b + 1] !== c.y || p[d + 1] !== c.y) return;
  const i = corner(c, p, a);
  if (i < 0) return;
  const j = corner(c, p, b),
    k = corner(c, p, d);
  if (j < 0 || k < 0) return;
  const ax = i % 3,
    az = Number(i >= 3),
    bx = j % 3,
    bz = Number(j >= 3),
    cx = k % 3,
    cz = Number(k >= 3);
  const panel = Math.min(ax, bx, cx);
  if (Math.max(ax, bx, cx) !== panel + 1 || (bz - az) * (cx - ax) - (bx - ax) * (cz - az) !== 1)
    return;
  // Number the four corners by x + 2*z with the panel minimum as origin.
  // Their sum is six. Repeating a triangle cannot replace its missing half.
  const absent = 6 - (ax + bx + cx - 3 * panel) - 2 * (az + bz + cz);
  c.masks[panel] = Number(c.masks[panel]) | (1 << absent);
}

/** @param field - Admitted V1 survey, not transfer-supplied port metadata.
 * @param cell - Signed block containing the first exterior station.
 * @param mesh - Range-checked near receipt used by the physical cook.
 * @returns Whether every dry arm pair owned here spans the full hub-to-hub
 * opening with upward, solid path faces. No assumptions on face order,
 * batching, choice of diagonal or vertex sharing. Not a generic mesh solver. */
export function supportsFrontierArms(field: SiteFrontier, cell: Cell, mesh: SiteGeometry): boolean {
  if (mesh.detail !== "near") return false;
  const pitch = field.plan.cellSize;
  const { pathHalf: half } = roadSection(pitch);
  const arms: Arm[] = [];
  for (const port of field.ports) {
    if (port.kind !== "road") continue;
    const [x, z] = port.at,
      [dx, dz] = port.out;
    if (Math.floor((x + dx) / side) !== cell[0] || Math.floor((z + dz) / side) !== cell[1])
      continue;
    // Measure the old and new hub rims independently. Subtract integer
    // origins first, then project the demanded cuts into the storage frame.
    const localX = x + 0.5 - (cell[0] + 0.5) * side,
      localZ = z + 0.5 - (cell[1] + 0.5) * side;
    const y = Math.fround(roadSurface(port.y, false));
    arms.push(
      arm(localX * pitch, localZ * pitch, dx, dz, y, pitch, half),
      arm((localX + dx) * pitch, (localZ + dz) * pitch, -dx, -dz, y, pitch, half),
    );
  }
  // Additional frontage can terminate at a different block from its lot.
  // Demand its complete road half from the *actual* signed hub. The opposite
  // half, where present, belongs to the stock and is checked independently.
  const seams = arms.length;
  if (field.growth)
    for (const {
      front: [x, z],
      item,
    } of field.plan.districts ?? []) {
      if (Math.floor(x / side) !== cell[0] || Math.floor(z / side) !== cell[1]) continue;
      const [dx, dz] = directions[item.turn];
      const a = (x + 0.5 - (cell[0] + 0.5) * side) * pitch,
        b = (z + 0.5 - (cell[1] + 0.5) * side) * pitch;
      arms.push(arm(a, b, -dx, -dz, Math.fround(roadSurface(item.y, false)), pitch, half));
    }
  if (!arms.length) return true;
  // At most two adjacent survey sides can own openings in one block.
  // A station has a two-face hub and up to four four-face arms. Add one
  // four-face retained extension per crossing. No per-frame rescans.
  if (seams > 4 * side || arms.length - seams > side * side) return false;
  let remaining = side * side * (2 + 4 * 4) + 4 * (seams / 2);
  for (const batch of mesh.batches) {
    if (
      (batch.material !== "earth" && batch.material !== "stone") ||
      !siteSurfaceBehavior(batch.material, "path").solid
    )
      continue;
    for (const range of batch.parts) {
      if (range.owner !== null || range.part !== "path") continue;
      remaining -= range.faceCount;
      if (remaining < 0) return false;
      const end = 3 * (range.firstFace + range.faceCount);
      for (let i = 3 * range.firstFace; i < end; i += 3) {
        const a = 3 * Number(batch.indices[i]),
          b = 3 * Number(batch.indices[i + 1]),
          d = 3 * Number(batch.indices[i + 2]);
        for (const c of arms) observe(c, batch.positions, a, b, d);
      }
    }
  }
  // Opposite omitted corners: (0,3) or (1,2), i.e. either full diagonal.
  return arms.every((c) => c.masks.every((m) => (m & 9) === 9 || (m & 6) === 6));
}
