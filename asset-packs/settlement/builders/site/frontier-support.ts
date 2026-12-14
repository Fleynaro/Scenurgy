import { issuedCollector, issuedPromenade } from "../../site/regions/materialization";
import { directions } from "../../site/lattice";
import { frontierSide as side, type FrontierPort, type SiteFrontier } from "../../site/frontier";
import type { Cell } from "../../site/model";
import type { SitePoint } from "./stream";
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
  metricStart?: number,
): Arm {
  const angle = dx ? (dx * Math.PI) / 2 : dz < 0 ? Math.PI : 0;
  // Newly authored collectors use exact signed-axis permutations, not
  // legacy trigonometry. The verge starts at the measured travel edge.
  const cos = metricStart === undefined ? Math.cos(angle) : dz,
    sin = metricStart === undefined ? Math.sin(angle) : dx;
  const xs = new Float32Array(6),
    zs = new Float32Array(6);
  for (let i = 0; i < 6; i++) {
    // Columns: left rim, centre, right rim. Rows: hub edge, survey cut.
    const u = ((i % 3) - 1) * half,
      v = i < 3 ? (metricStart ?? half) : pitch / 2;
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

function portCell({ at: [x, z], out: [dx, dz] }: FrontierPort): Cell {
  return [Math.floor((x + dx) / side), Math.floor((z + dz) / side)];
}

function portArms(port: FrontierPort, cell: Cell, pitch: number, half: number) {
  const [x, z] = port.at,
    [dx, dz] = port.out;
  // Measure the old and new hub rims independently. Subtract the integer
  // origins first, then project the cuts into this block's storage frame.
  const localX = x + 0.5 - (cell[0] + 0.5) * side;
  const localZ = z + 0.5 - (cell[1] + 0.5) * side;
  const y = Math.fround(roadSurface(port.y, false));
  return [
    arm(localX * pitch, localZ * pitch, dx, dz, y, pitch, half),
    arm((localX + dx) * pitch, (localZ + dz) * pitch, -dx, -dz, y, pitch, half),
  ] as const;
}
const complete = (c: Arm) => c.masks.every((m) => (m & 9) === 9 || (m & 6) === 6);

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
    const [bx, bz] = portCell(port);
    if (bx !== cell[0] || bz !== cell[1]) continue;
    arms.push(...portArms(port, cell, pitch, half));
  }
  // Additional frontage can terminate at a different block from its lot.
  // Demand its complete road half from the *actual* signed hub. The opposite
  // half, where present, belongs to the stock and is checked independently.
  const seams = arms.length;
  let widened = false;
  if (field.growth)
    for (const {
      front: [x, z],
      item,
    } of field.plan.districts ?? []) {
      if (Math.floor(x / side) !== cell[0] || Math.floor(z / side) !== cell[1]) continue;
      const [dx, dz] = directions[item.turn];
      const a = (x + 0.5 - (cell[0] + 0.5) * side) * pitch,
        b = (z + 0.5 - (cell[1] + 0.5) * side) * pitch;
      const street = issuedCollector(field, x, z);
      const start = street
        ? (street.axis === 0 ? dx : dz) === 0
          ? street.lane
          : half
        : issuedPromenade(field, x, z)
          ? half
          : undefined;
      if (start !== undefined) widened = true;
      arms.push(arm(a, b, -dx, -dz, Math.fround(roadSurface(item.y, false)), pitch, half, start));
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
      if (
        range.owner !== null ||
        (range.part !== "path" &&
          !(
            widened &&
            batch.material === "stone" &&
            (range.part.startsWith("street.collector.") ||
              range.part.startsWith("street.promenade.")) &&
            range.part.includes(".landing.")
          ))
      )
        continue;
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
  return arms.every(complete);
}

export interface FrontierMouthContact {
  readonly owner: string | null;
  readonly positions: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
}

export interface FrontierMouth {
  readonly id: string;
  readonly cell: Cell;
  readonly station: Cell;
  readonly out: Cell;
  /** Order is each half's own left, centre, right; do not round or average them. */
  readonly retainedRim: readonly [SitePoint, SitePoint, SitePoint];
  readonly exteriorRim: readonly [SitePoint, SitePoint, SitePoint];
}

function rim(c: Arm): FrontierMouth["retainedRim"] {
  // Exact Float32 vertex values; six independently observed corners guarantee
  // these are literal coordinates in both indexed streams, not height samples.
  const point = (i: number): SitePoint => {
    const x = c.x[i],
      z = c.z[i];
    if (x === undefined || z === undefined) throw Error("Missing observed rim corner");
    return [x, c.y, z];
  };
  return [point(3), point(4), point(5)];
}

/**
 * Observe one nominated old/exterior boundary from both visible and independently
 * supplied native surfaces. The caller authenticates the field, cell and contact
 * snapshot: matching metadata alone is not authority to attach a road. A vacant
 * dry cell or a display-only arm cannot stand in for the requested mouth.
 */
export function observeFrontierRoadMouth(
  field: SiteFrontier,
  cell: Cell,
  portId: string,
  mesh: SiteGeometry,
  contact: FrontierMouthContact,
): FrontierMouth | undefined {
  if (
    mesh.detail !== "near" ||
    mesh.coverage.size !== side ||
    mesh.coverage.firstRow !== 0 ||
    mesh.coverage.endRow !== side ||
    mesh.batches.length > 512 ||
    mesh.coverage.cellSize !== field.plan.cellSize ||
    contact.owner !== null ||
    !(contact.positions instanceof Float32Array) ||
    !(contact.indices instanceof Uint16Array || contact.indices instanceof Uint32Array) ||
    !(contact.positions.buffer instanceof ArrayBuffer) ||
    !(contact.indices.buffer instanceof ArrayBuffer) ||
    contact.positions.length > 576000 ||
    contact.positions.length % 3 ||
    contact.indices.length % 3 ||
    contact.indices.length > 192000
  )
    return;
  const port = field.ports.find((p) => p.id === portId && p.kind === "road");
  if (!port) return;
  const [bx, bz] = portCell(port);
  const [x, z] = port.at,
    [dx, dz] = port.out;
  if (bx !== cell[0] || bz !== cell[1] || field.sample(x + dx, z + dz).port !== port.id) return;
  const pitch = field.plan.cellSize,
    half = roadSection(pitch).pathHalf;
  const visible = portArms(port, cell, pitch, half),
    physical = portArms(port, cell, pitch, half);
  let remaining = side * side * 18 + 16 * side;
  for (const batch of mesh.batches) {
    const behavior = siteSurfaceBehavior(batch.material, "path");
    if (
      (batch.material !== "earth" && batch.material !== "stone") ||
      !behavior.solid ||
      !behavior.opaque
    )
      continue;
    for (const range of batch.parts) {
      if (range.owner !== null || range.part !== "path") continue;
      if (
        !Number.isSafeInteger(range.firstFace) ||
        range.firstFace < 0 ||
        !Number.isSafeInteger(range.faceCount) ||
        range.faceCount < 1 ||
        (range.firstFace + range.faceCount) * 3 > batch.indices.length
      )
        return;
      remaining -= range.faceCount;
      if (remaining < 0) return;
      const end = 3 * (range.firstFace + range.faceCount);
      for (let i = 3 * range.firstFace; i < end; i += 3)
        for (const a of visible)
          observe(
            a,
            batch.positions,
            3 * Number(batch.indices[i]),
            3 * Number(batch.indices[i + 1]),
            3 * Number(batch.indices[i + 2]),
          );
    }
  }
  if (!visible.every(complete)) return;
  for (let i = 0; i < contact.indices.length; i += 3) {
    const x = 3 * Number(contact.indices[i]),
      y = 3 * Number(contact.indices[i + 1]),
      z = 3 * Number(contact.indices[i + 2]);
    if (
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(y) ||
      !Number.isSafeInteger(z) ||
      Math.max(x, y, z) + 2 >= contact.positions.length
    )
      return;
    for (const a of physical) observe(a, contact.positions, x, y, z);
  }
  if (!physical.every(complete)) return;
  return {
    id: port.id,
    cell: [...cell],
    station: [...port.at],
    out: [...port.out],
    retainedRim: rim(physical[0]),
    exteriorRim: rim(physical[1]),
  };
}
