import type { GalleryMesh, WearableRing } from "@scenurgy/asset-sdk";

/** A measured contour in one horizontal skin section, before allowances.
 * The centre can drift along a tilted or asymmetric limb. */
interface Section {
  /** Elevation in the body's +Y-up bind frame, metres. */ readonly y: number;
  /** Lateral centre in metres. */ readonly x: number;
  /** Forward centre in metres. */ readonly z: number;
  /** Lateral radius at the centreline. */ readonly half: number;
  /** Cross-section depth relative to width. */ readonly aspect: number;
  /** Interleaved XZ endpoints of the planar cut. */ readonly cut: readonly number[];
}

/** Intersect every indexed edge with a horizontal plane. A triangle cut is
 * a segment; its farthest point from any fixed centre is an endpoint.
 * @param draws - Exact compacted anatomical owners, in bind metres.
 * @param y - Interior station, quantized to the emitted Float32 plane.
 * @returns Cut vertices and their local bounds centre. An absent section is not a thin limb. */
function measure(draws: readonly GalleryMesh[], y: number): Section {
  const section: number[] = [];
  let left = Infinity,
    right = -Infinity,
    back = Infinity,
    front = -Infinity;
  for (const { positions: p, indices: t } of draws) {
    for (let i = 0; i < t.length; i++) {
      const a = 3 * (t[i] ?? -1),
        b = 3 * (t[i % 3 === 2 ? i - 2 : i + 1] ?? -1);
      const ay = p[a + 1] ?? NaN,
        by = p[b + 1] ?? NaN;
      // A vertex on the plane belongs to its outgoing edge. This includes
      // both ends of a coplanar edge without dividing by its zero height.
      if (ay !== y && !((ay < y && by > y) || (ay > y && by < y))) continue;
      const f = ay === y ? 0 : (y - ay) / (by - ay);
      const x = (1 - f) * (p[a] ?? NaN) + f * (p[b] ?? NaN);
      const z = (1 - f) * (p[a + 2] ?? NaN) + f * (p[b + 2] ?? NaN);
      section.push(x, z);
      left = Math.min(left, x);
      right = Math.max(right, x);
      back = Math.min(back, z);
      front = Math.max(front, z);
    }
  }
  if (!(left < right && back < front)) throw RangeError("Missing or flat sleeve section");
  const x = (left + right) / 2,
    z = (front + back) / 2;
  return {
    x,
    y,
    z,
    half: (right - left) / 2,
    aspect: (front - back) / (right - left),
    cut: section,
  };
}

/** One disk in the common Z-normalized section plane. */
interface Disk {
  /** Lateral centre, metres. */ x: number;
  /** Depth centre, metres divided by the common stretch. */ z: number;
  /** Bind elevation, metres. */ readonly y: number;
  /** Minimum enclosing radius in the normalized plane. */ radius: number;
}

/** Correct a positive support deficit in a nonzero direction. Splitting
 * the deficit equally between centre movement and radius growth preserves
 * every point of the previous disk while reaching the new support point.
 * @param disk - Enclosing section modified in place.
 * @param dx - Direction along X in normalized metres.
 * @param dz - Direction along the normalized Z axis.
 * @param length - Positive length of that direction.
 * @param deficit - Extra radial reach required in that direction, metres. */
function grow(disk: Disk, dx: number, dz: number, length: number, deficit: number): void {
  const lift = deficit / 2;
  disk.radius += lift;
  disk.x += (lift * dx) / length;
  disk.z += (lift * dz) / length;
}

/** Limit the slope of each meridian by opening the cloth, never by
 * clipping the underlying shape. The smallest disk enclosing the original
 * target and its neighbour contracted by the permitted slope is tangent
 * to both on their far sides, unless one disk already contains the other.
 * @param from - Known neighbouring disk.
 * @param into - Adjacent disk expanded in place, if required. */
function drape(from: Disk, into: Disk): void {
  // A 3:4 rise is a tailoring choice. Sharp appendages otherwise make
  // adjacent faces nearly fold back through their shared shading normal.
  const reach = from.radius - 0.75 * Math.abs(from.y - into.y);
  const x = from.x - into.x,
    z = from.z - into.z,
    d = Math.hypot(x, z);
  if (d + reach <= into.radius) return;
  if (d + into.radius <= reach) {
    into.x = from.x;
    into.z = from.z;
    into.radius = reach;
  } else grow(into, x, z, d, d + reach - into.radius);
}

/** Fit an open elliptical loft without assuming matched body and textile topology.
 * @param draws - Indexed skin of the upright segment.
 * @param heights - Increasing bind-space elevations in metres, hem to cuff.
 * @param steps - Side count of the actual open loft at the requested detail.
 * @param offset - Minimum horizontal allowance above skin, including prior layers.
 * @param rolls - Outward binding relief at each station in metres.
 * @returns Ordered body-space rings for an unrotated SDK loft at the origin.
 * A missing cut or over-budget solve refuses the garment rather than erasing skin. */
export function sleeveSections(
  draws: readonly GalleryMesh[],
  heights: readonly number[],
  steps: number,
  offset: number,
  rolls: readonly number[],
): WearableRing[] {
  // At most 32 sections × 48k edges, plus a corner pass per interval.
  // Limit work before allocating any cut; the body-wide budget alone is looser.
  if (
    heights.length < 2 ||
    heights.length > 32 ||
    draws.reduce((n, d) => n + d.indices.length, 0) > 48_000
  )
    throw RangeError("Sleeve section budget exceeded");
  const cuts = heights.map((y) => measure(draws, Math.fround(y)));
  // A single axial stretch makes corresponding polygon edges parallel. Thus
  // a section between rows really is linear, regardless of which diagonal
  // triangulates a side. Prefer extra depth to widening the inseam.
  const aspect = Math.max(1, ...cuts.map((s) => s.aspect));
  // Seed with half the measured width. A corner escaping this disk
  // expands the near side without unnecessarily bloating the opposite
  // inseam. A box-centred enclosing circle can reject asymmetric growth.
  const rings = cuts.map(({ x, y, z, cut, half }) => {
    const disk = { x, y, z: z / aspect, radius: half };
    for (let i = 0; i < cut.length; i += 2) {
      const dx = (cut[i] ?? NaN) - disk.x,
        dz = (cut[i + 1] ?? NaN) / aspect - disk.z;
      const length = Math.hypot(dx, dz);
      if (length > disk.radius) grow(disk, dx, dz, length, length - disk.radius);
    }
    return disk;
  });
  for (let i = 1; i < rings.length; i++) {
    const low = rings[i - 1],
      high = rings[i];
    if (!low || !high || !(low.y < high.y)) throw RangeError("Collapsed sleeve interval");
    // Between stations the loft centre and radius vary linearly. Distance
    // from that moving centre minus the interpolated radius is convex.
    // Its maximum on a clipped skin triangle occurs at an edge cut (already
    // enclosed) or at an original vertex. Expand both endpoint disks by
    // half a shortfall AND shift them the same distance towards the outlier.
    // Each new disk contains the previous one by the triangle inequality,
    // also between stations. A lateral spur therefore expands its own side
    // rather than unnecessarily inflating the inseam in the other direction.
    for (const { indices, positions: p } of draws) {
      for (const j of indices) {
        const y = p[3 * j + 1] ?? NaN;
        if (y <= low.y || y >= high.y) continue;
        const t = (y - low.y) / (high.y - low.y);
        const dx = (p[3 * j] ?? NaN) - (low.x + t * (high.x - low.x));
        const dz = (p[3 * j + 2] ?? NaN) / aspect - (low.z + t * (high.z - low.z));
        const length = Math.sqrt(dx * dx + dz * dz);
        const missing = length - (low.radius + t * (high.radius - low.radius));
        if (missing > 0) {
          grow(low, dx, dz, length, missing);
          grow(high, dx, dz, length, missing);
        }
      }
    }
  }
  // Two ordered sweeps propagate the steepest remaining support in
  // each direction. Expanding towards a neighbour preserves the opposite
  // far point, hence does not undo the existing reverse bound.
  for (const [i, ring] of rings.entries()) {
    ring.radius += rolls[i] ?? 0;
    const prev = rings[i - 1];
    if (prev) drape(prev, ring);
  }
  for (let i = rings.length - 2; i >= 0; i--) {
    const a = rings[i + 1],
      b = rings[i];
    if (a && b) drape(a, b);
  }
  // Polygon chords sit inside a circle: divide by the apothem factor so
  // even a coarse side, not just its vertices, clears the requested disk.
  const apothem = Math.cos(Math.PI / steps);
  return rings.map(({ x, y, z, radius }) => {
    const r = (radius + offset) / apothem;
    return [y, r, r * aspect, x, z * aspect];
  });
}
