import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { CrownSector } from "@scenurgy/nature-pack/landscape";
import type { SitePoint } from "./stream";

// A dry specimen may spend less than three quarters of its leader
// height on climbing the hillside, but must keep a quarter of its
// radius in every direction for the response to be worth taking.
const riseBudget = 0.72;
const minimumWidth = 0.25;

/** @param sector - Eight dry half-station facets incident to the collar.
 * @param radius - Sprig envelope in metres. @param height - Growth ceiling.
 * @returns A common affine envelope and native growth settings, independent
 * of the requested tier or any neighbouring page's arrival.
 *
 * Avoid bowing leaf vertices independently: a coarse cane is one straight
 * chord, and a blade attached midway would no longer meet that chord.
 * Instead measure a safe axis for the entire shrub. On each incident
 * plane the gradient is the rise on a cardinal edge and the remaining
 * rise on the adjoining diagonal. A dry runnel only lowers this bound. */
export function exposedBrush(sector: CrownSector, radius: number, height: number) {
  const e = sector.edges;
  let largest = 0,
    u = 0,
    v = 0;
  const slopes: [number, number][] = [];
  // Each row is a gradient in metres per metre, not an elevation.
  const record = (x: number, z: number) => {
    slopes.push([x, z]);
    const length = x * x + z * z;
    if (length > largest) {
      largest = length;
      u = x;
      v = z;
    }
  };
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const a = Number(e[4 + i]),
        b = Number(e[4 + 3 * j]),
        c = Number(e[4 + i + 3 * j]);
      record(i * a, j * (c - a));
      record(i * (c - b), j * b);
    }
  const grade = Math.sqrt(largest);
  const load = (grade * radius) / height;
  // Leave low, open growth in place. Under pressure raise the lowest
  // active leaf sites and angle their tips up, on Nature's 0.01 grid.
  if (load <= 0.2 || load > riseBudget / minimumWidth) return;
  const t = Math.min(1, (load - 0.2) / 0.58);
  const shape = {
    // Distant leaves are larger than close blades. Keep even a triangular
    // tip thick enough to hold the folded base of the same optical leaf.
    fold: 0.08,
    taper: 0.48,
    clear: Math.round(16 + 54 * t) / 100,
    lift: Math.round(39 + 36 * t) / 100,
    dome: Math.round(39 - 29 * t) / 100,
  };
  u /= grade;
  v /= grade;
  // Limit the largest projected rise to 72% of the leader; retain
  // extra spread along contours until another sector becomes limiting.
  // For T = diag(along, across) in this basis, the squared steepness
  // of each transformed plane is (along*g.u)^2 + (across*g.v)^2.
  const max = (riseBudget * height) / radius;
  const along = Math.min(1, max / grade);
  let across = 1;
  if (along < 1)
    for (const [x, z] of slopes) {
      const axis = (u * x + v * z) * along,
        tangent = u * z - v * x;
      const room = max * max - axis * axis;
      if (room < across * across * tangent * tangent && Math.abs(tangent) > 1e-8)
        across = Math.max(along, Math.sqrt(Math.max(0, room)) / Math.abs(tangent));
    }
  // Never collapse a shrub into a line to hide a cliff. On exceptional
  // spikes this bounded growth response is not a clearance certificate.
  return { shape, u, v, along, across, slopes };
}

/** @param fit - Bounded orientation-preserving compression.
 * @param root - Established owner-local root, never a redraw or offset.
 * @param points - Submitted positions after growth and yaw.
 * @param shading - Matching unit normals; apply the inverse transpose.
 * @param source - Native Nature ranges, before writing any face.
 * @returns False to retain the entire archived specimen on a spike.
 * A common affine map preserves every cane to leaf connection as well
 * as the two polar witnesses of the rooted stock. Height is unchanged. */
export function narrowBrush(
  fit: NonNullable<ReturnType<typeof exposedBrush>>,
  root: SitePoint,
  points: SitePoint[],
  shading: SitePoint[],
  source: { readonly batch: GeometryBatch; readonly media: ReadonlyMap<string, string> },
) {
  const { u, v, slopes } = fit;
  let { along, across } = fit;
  // A path to any leaf may cross several facets. Its net rise cannot
  // exceed the largest directional rise across those eight gradients.
  // Each bound is linear, so proving it at all three corners suffices
  // for the continuous blade, even if its centre is on another facet.
  // The collar has no runnel and erosion only lowers the outer grade.
  const { surfaces, indices } = source.batch;
  let extra = 1;
  for (const patch of surfaces) {
    if (source.media.get(patch.slot) !== "foliage") continue;
    for (let i = patch.firstIndex; i < patch.firstIndex + patch.indexCount; ++i) {
      const p = points[Number(indices[i])];
      if (!p) throw Error("Missing native brush vertex");
      const x = p[0] - root[0],
        z = p[2] - root[2];
      const a = along * (x * u + z * v),
        b = across * (z * u - x * v);
      const dx = u * a - v * b,
        dz = v * a + u * b,
        clearance = p[1] - root[1] - 0.012;
      if (clearance <= 0) return false;
      for (const [gx, gz] of slopes) {
        const rise = dx * gx + dz * gz;
        if (rise * extra > clearance) extra = clearance / rise;
      }
    }
  }
  if (along * extra < minimumWidth) return false;
  along *= extra;
  across *= extra;
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      n = shading[i];
    if (!p || !n) throw Error("Incomplete woody growth");
    const x = p[0] - root[0],
      z = p[2] - root[2];
    const a = along * (x * u + z * v),
      b = across * (z * u - x * v);
    const c = (n[0] * u + n[2] * v) / along,
      d = (n[2] * u - n[0] * v) / across;
    const h = Math.hypot(c, n[1], d);
    points[i] = [
      Math.fround(root[0] + a * u - b * v),
      Math.fround(p[1]),
      Math.fround(root[2] + a * v + b * u),
    ];
    shading[i] = [
      Math.fround((c * u - d * v) / h),
      Math.fround(n[1] / h),
      Math.fround((c * v + d * u) / h),
    ];
  }
  return true;
}
