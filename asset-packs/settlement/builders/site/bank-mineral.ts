import type { Cell, SitePlan } from "../../site/model";
import type { SiteGroundProvider } from "../../site/relief";
import { verticalHit, type MineralBed } from "./mineral-bed";
import { Stock, type SitePoint } from "./stream";
import { metres, sample, terrainQuad } from "./terrain-surface";

/** @param p - Retained survey or signed page with its existing halo.
 * @param x - Local column of the unjittered, dry station.
 * @param z - Local row of the same station.
 * @param key - Absolute address, needed by the bank width field.
 * @param finish - Exact installed material/shore profile.
 * @param radius - Radius of the complete Nature cluster, including its chip, in metres.
 * @param burial - Installed fraction of each chord inside its own supporting facet.
 * @returns A metric bearing on the actual dry cut, or no permission to
 * move either shell. Only call on full, unsplit neighbourhoods.
 *
 * The grade between a river and a rock is NOT the original station
 * diagonal. Sign clipping, drop subdivisions, shore exposure and the
 * laterally skewed lip can all change the supporting plane. Visit the
 * same four local quads through a measurement-only sink. No neighbour
 * mesh is required; the two-station halo also contains each bank's
 * cardinal width probes. Never request another job from a Worker. */
export function bankBed(
  p: SitePlan,
  x: number,
  z: number,
  key: Cell,
  finish: NonNullable<SiteGroundProvider["finish"]>,
  radius: number,
  burial: number,
): MineralBed | undefined {
  const n = p.size;
  // Half-cell seams have their own knots. A clearing may be a sealed
  // building, road or cave interface, not available incidental ground.
  if (Math.min(x, z) < 1 || Math.max(x, z) >= n - 1) return;
  let shore = false;
  for (let j = z - 1; j <= z + 1; j++)
    for (let i = x - 1; i <= x + 1; i++) {
      const t = p.tiles[j * n + i];
      if (!t || t.road || t.bridge || t.excluded || (!t.water && !t.rock && !t.vegetation)) return;
      if (t.water) shore = true;
    }
  if (!shore) return;
  const u = metres(x, p),
    v = metres(z, p);
  // Keep the entire square enclosing the cluster dry, including every
  // secant and any segment between two vertices. Expand by at least a
  // quarter millimetre and several Float32 ulps at the submitted scale.
  // Overlapping polygon bounds are sufficient to REFUSE, never approve.
  const margin = radius + Math.max(0.00025, (Math.abs(u) + Math.abs(v) + radius) * 2 ** -20);
  const facets: [SitePoint, SitePoint, SitePoint][] = [];
  const guard = { wet: false };
  const check = new Stock(
    {
      detail: "near",
      face(_owner, _part, material, _color, points) {
        let left = Infinity,
          right = -Infinity,
          near = Infinity,
          far = -Infinity;
        for (const [a, , b] of points) {
          left = Math.min(left, a);
          right = Math.max(right, a);
          near = Math.min(near, b);
          far = Math.max(far, b);
        }
        if (right < u - margin || left > u + margin || far < v - margin || near > v + margin)
          return;
        if (material !== "earth") {
          guard.wet = true;
          return;
        }
        // The submitted face uses this same fan even when clipping
        // changes the first corner or gives a nonplanar quadrilateral.
        for (let i = 2; i < points.length; i++) {
          const a = points[0],
            b = points[i - 1],
            c = points[i];
          if (!a || !b || !c) throw Error("Incomplete bank support");
          facets.push([a, b, c]);
        }
      },
    },
    null,
    [0, 0, 0],
  );
  // A water sample in the 3x3 collar suppresses every incident dry
  // contour fan (4x4 dry clearance). There can be no runnels without
  // those fans, and the optional spill changes only Y inside wet faces.
  // The installation seals the same headwaters/v2 contour in both readers.
  const at = (i: number, j: number) =>
    sample(i, j, p, finish, key[0] - x, key[1] - z, "headwaters/v2");
  for (let j = z - 1; j <= z; j++)
    for (let i = x - 1; i <= x; i++) {
      terrainQuad(check, at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j));
      if (guard.wet) return;
    }
  return {
    burial,
    grade(a, b) {
      if (Math.max(Math.abs(a - u), Math.abs(b - v)) <= margin)
        for (const [i, j, k] of facets) {
          const h = verticalHit(i, j, k, a, b);
          if (h !== undefined) return h;
        }
      // A complete dry footprint is a precondition of this receipt.
      // Do not invent a plane or extrapolate the river if that contract drifts.
      throw Error("Uncovered mineral bearing on a clipped bank");
    },
  };
}
