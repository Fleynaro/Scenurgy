import { frontierSide as side, type SiteFrontier } from "../../site/frontier";
import { directions } from "../../site/lattice";
import type { SitePlacement } from "../../site/model";
import { matchesParcel } from "../../site/parcel";
import { exactSeamPitch } from "../../site/regions/page-seam";
import type { FrontierBlock } from "./frontier";
import { siteRangeBehavior } from "./optics";
import type { SiteStockRegistry } from "./stock";
import type { SiteBatch, SiteGeometry } from "./stream";

/** @param b - One complete indexed ground draw.
 * @param pitch - Metres per station, exact after rebasing.
 * @param grade - Independently surveyed elevation.
 * @param x - Placement column in page coordinates.
 * @param z - Placement row in page coordinates.
 * @param rx - Rotated half width in stations.
 * @param rz - Rotated half depth in stations.
 * @returns Face ordinals strictly inside the pad. Count, AABB or total
 * area alone would accept a doubled half-quad in place of its neighbour. */
function panels(
  b: SiteBatch,
  pitch: number,
  grade: number,
  x: number,
  z: number,
  rx: number,
  rz: number,
) {
  const count = side * side * 2;
  const part = b.parts[0];
  if (
    b.material !== "earth" ||
    b.parts.length !== 1 ||
    part?.part !== "ground" ||
    part.owner !== null ||
    part.firstFace !== 0 ||
    part.faceCount !== count ||
    b.indices.length !== 3 * count
  )
    return;
  const use = siteRangeBehavior(b, part);
  if (!use.opaque || !use.solid) return;
  const masks = new Uint8Array(side * side);
  const retired: number[] = [];
  const station = (i: number) => {
    const corner = 3 * Number(b.indices[i]);
    const u = Number(b.positions[corner]) / pitch + (side - 1) / 2;
    const v = Number(b.positions[corner + 2]) / pitch + (side - 1) / 2;
    if (
      !Number.isInteger(u) ||
      !Number.isInteger(v) ||
      Math.min(u, v) < 0 ||
      Math.max(u, v) > side ||
      b.positions[corner + 1] !== Math.fround(grade)
    )
      return;
    return [u, v] as const;
  };
  for (let i = 0; i < count; i++) {
    const a = station(3 * i),
      c = station(3 * i + 1),
      d = station(3 * i + 2);
    if (!a || !c || !d) return;
    const u = Math.min(a[0], c[0], d[0]),
      v = Math.min(a[1], c[1], d[1]);
    if (
      Math.max(a[0], c[0], d[0]) !== u + 1 ||
      Math.max(a[1], c[1], d[1]) !== v + 1 ||
      (c[1] - a[1]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[1] - a[1]) !== 1
    )
      return;
    // Canonical diagonal connects 00 to 11. Each ordered face omits
    // exactly one of the two other corners: 01 (bit 2) or 10 (bit 1).
    const bit = 1 << (6 - (a[0] + c[0] + d[0] - 3 * u) - 2 * (a[1] + c[1] + d[1] - 3 * v));
    const k = v * side + u;
    if (!(bit & 6) || Number(masks[k]) & bit) return;
    masks[k] = Number(masks[k]) | bit;
    if (u >= x - rx && u < x + rx && v >= z - rz && v < z + rz) retired.push(i);
  }
  if (!masks.every((m) => m === 6) || retired.length !== 8 * rx * rz) return;
  return Object.freeze(retired);
}

/** @param local - Independently verified provider packet in its own +Z frame.
 * @param x - Local half span in metres. @param z - Local half run in metres.
 * @returns Whether the exact level rim is singly covered with outward
 * orientation. Different subdivisions may meet on the same straight grade.
 * An authorised cut must not rely on two nearly equal bounding boxes. */
function collar(local: SiteGeometry, x: number, z: number) {
  const sides = Array.from({ length: 4 }, () => [] as [number, number][]);
  for (const b of local.batches) {
    let first = 0;
    for (const part of b.parts) {
      const behavior = siteRangeBehavior(b, part);
      if (!behavior.opaque || !behavior.solid || part.firstFace !== first || part.faceCount < 1)
        return false;
      first += part.faceCount;
    }
    if (first * 3 !== b.indices.length) return false;
    const p = b.positions;
    for (let i = 0; i < b.indices.length; ++i) {
      const a = 3 * Number(b.indices[i]),
        c = 3 * Number(b.indices[i % 3 === 2 ? i - 2 : i + 1]);
      const ax = Number(p[a]),
        az = Number(p[a + 2]),
        cx = Number(p[c]),
        cz = Number(p[c + 2]);
      if (Math.abs(ax) > x || Math.abs(az) > z) return false;
      const alongZ = ax === cx && Math.abs(ax) === x;
      if (!alongZ && !(az === cz && Math.abs(az) === z)) continue;
      if (p[a + 1] !== 0 || p[c + 1] !== 0) return false;
      const k = alongZ ? (ax < 0 ? 0 : 1) : az > 0 ? 2 : 3;
      const sign = k % 2 ? -1 : 1;
      const lo = sign * (alongZ ? az : ax),
        hi = sign * (alongZ ? cz : cx);
      if (!(lo < hi)) return false;
      sides[k]?.push([lo, hi]);
    }
  }
  return sides.every((intervals, k) => {
    const half = k < 2 ? z : x;
    let edge = -half;
    for (const [lo, hi] of intervals.sort((a, b) => a[0] - b[0])) {
      if (lo !== edge) return false;
      edge = hi;
    }
    return edge === half;
  });
}

/** Detached physical preflight, never a writer, stock selection or authority.
 * @param field - Authenticated unaltered frontier in this realm.
 * @param page - Actual complete near or far page from this same source.
 * @param stock - Installed registry bound to the source.
 * @param item - Proposed signed orientation and footprint, not a movement
 * of any retained owner. Explicit local position requirements cannot migrate.
 * @param local - Installed candidate in the same detail tier and original
 * provider frame. Its own verifier must admit the complete gallery.
 * @returns Observed cut face ordinals and frame, or no evidence. This accepts
 * only a bare, level page with an entire dry collar and one free approach.
 * Neither a stale observation nor the array itself licenses geometry changes. */
export function measureDryPadCut(
  field: SiteFrontier,
  page: FrontierBlock,
  stock: SiteStockRegistry,
  item: SitePlacement,
  local: SiteGeometry,
) {
  const { geometry: g, cell } = page;
  const pitch = field.plan.cellSize,
    row = stock.form(item.form);
  if (
    !g ||
    !exactSeamPitch(pitch) ||
    field.growth ||
    field.plan.districts ||
    field.plan.placed.some((owner) => owner.id === item.id) ||
    !cell.every((n) => Number.isSafeInteger(n) && Math.abs(n) < 2 ** 31) ||
    !item.at.every(Number.isSafeInteger) ||
    !Number.isInteger(item.turn) ||
    item.turn < 0 ||
    item.turn >= directions.length ||
    item.pavedEntry ||
    item.topology ||
    !Number.isFinite(item.y) ||
    row?.groundJoint !== "replace-graded-pad/v1" ||
    !row.verify ||
    row.approaches ||
    item.support !== "land" ||
    !item.entrance ||
    item.bay ||
    item.socket ||
    item.joint ||
    item.pin ||
    item.region ||
    item.centreMask ||
    item.allowedCells ||
    (item.facing !== undefined && item.facing !== item.turn) ||
    !matchesParcel(row, item, pitch) ||
    g.detail !== local.detail ||
    g.owners.length ||
    g.batches.length !== 1 ||
    g.coverage.size !== side ||
    g.coverage.firstRow !== 0 ||
    g.coverage.endRow !== side ||
    g.coverage.cellSize !== pitch ||
    g.nextSurface !== undefined ||
    local.coverage.size !== 1 ||
    local.coverage.firstRow !== 0 ||
    local.coverage.endRow !== 1 ||
    local.coverage.cellSize !== pitch ||
    local.nextSurface !== undefined ||
    local.owners.length !== 1 ||
    local.owners[0]?.id !== item.id ||
    local.batches.length > 10
  )
    return;
  const axis = directions[item.turn],
    b = g.batches[0];
  if (!b) return;
  const [dx, dz] = axis;
  const sx = cell[0] * side,
    sz = cell[1] * side;
  const x = item.at[0] - sx,
    z = item.at[1] - sz;
  const w = (item.width - 1) / 2,
    d = (item.depth - 1) / 2,
    rx = dx ? d : w,
    rz = dx ? w : d;
  // The approach station needs a further complete support panel under
  // the capsule's outer half. A page-edge doorway cannot self-certify it.
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(d) ||
    Math.min(w, d) < 1 ||
    x - rx < 1 ||
    x + rx >= side ||
    z - rz < 1 ||
    z + rz >= side ||
    Math.max(Math.abs(x + dx * (d + 2) - side / 2), Math.abs(z + dz * (d + 2) - side / 2)) >
      side / 2
  )
    return;
  for (let j = 0; j <= side; ++j)
    for (let i = 0; i <= side; ++i) {
      const u = sx + i,
        v = sz + j;
      if (u >= -1 && v >= -1 && u <= field.plan.size && v <= field.plan.size) return;
      const t = field.sample(u, v);
      if (
        t.road ||
        t.water ||
        t.bridge ||
        t.excluded ||
        t.port ||
        t.vegetation !== 0 ||
        t.rock !== 0 ||
        t.y !== item.y
      )
        return;
    }
  const retired = panels(b, pitch, item.y, x, z, rx, rz);
  if (!retired) return;
  // Do not iterate unbounded candidate streams before entry to the
  // pack verifier, even if someone fabricates a small aggregate AABB.
  // Twelve thousand triangles is a detached proof ceiling, not a larger
  // provider grant; the installed verifier can demand a smaller envelope.
  let remaining = 12000;
  for (const batch of local.batches) {
    if (
      batch.indices.length % 3 ||
      (remaining -= batch.indices.length / 3) < 0 ||
      batch.parts.length > batch.indices.length / 3
    )
      return;
  }
  if (!row.verify(item, local) || !collar(local, w * pitch, d * pitch)) return;
  const origin = [
    (x + 0.5 - side / 2) * pitch,
    Math.fround(item.y),
    (z + 0.5 - side / 2) * pitch,
  ] as const;
  return Object.freeze({
    retired,
    origin: Object.freeze(origin),
    outward: Object.freeze([dx, dz] as const),
  });
}
