import type { BuildingSurvey } from "../../construction";
import type { Draft, V } from "../../houses/draft";
import { rotation, sub } from "../../houses/mesh";
import { gauge } from "./frame";

/** A convex roof tile already clipped at the eaves, glazing or a cowl.
 * @param points - Upper skin in site coordinates.
 * @returns Gradient of y over x,z. Sum a triangle fan from its first vertex.
 * For narrow clipped fragments this avoids dividing by the area of an
 * arbitrarily small first triangle. Vertical surfaces are not roof tiles. */
function gradient(points: readonly V[]) {
  const a = points[0] as V;
  let nx = 0,
    ny = 0,
    nz = 0;
  for (let i = 2; i < points.length; i++) {
    const [x, y, z] = sub(points[i - 1] as V, a),
      [u, v, w] = sub(points[i] as V, a);
    nx += y * w - z * v;
    ny += z * u - x * w;
    nz += x * v - y * u;
  }
  if (!ny) throw Error("Roof contact requires a positive projected area");
  return [-nx / ny, -nz / ny] as const;
}

/** @param d - Reference bill of stock, never the currently resident mesh.
 * @returns Inclined, part-owned contact stock for the weather skin and lights.
 * One analytic plane supplies each orientation. Cut a varying-width tile into
 * short strips only along its gradient. A single rectangle suffices for
 * straight, parallel sides. Conservative overhang at a curved perimeter is
 * preferable to a crack. Ventilation wells have straight edges and their
 * centres stay open because the draft already split the owning tile.
 * Opaque panels and windows retain their own optical meaning independently. */
export function roofContacts(d: Draft) {
  const out: BuildingSurvey["bearings"][number][] = [];
  for (const { id, type, points, outward } of d.shapes) {
    if ((type !== "RoofDeck" && type !== "ShedLight") || !points || !outward || outward[1] <= 0)
      continue;
    const [gx, gz] = gradient(points);
    const slope = Math.hypot(gx, gz);
    const cx = slope > 1e-9 ? gx / slope : 1,
      cz = slope > 1e-9 ? gz / slope : 0;
    const rotationY = Math.atan2(-cz, cx),
      angle = Math.atan(slope),
      cos = Math.cos(angle);
    const orientation = rotation({ rotateZ: angle, rotateY: rotationY });
    const origin = points[0] as V;
    // u is uphill run in plan, v is level along a contour line. Local y
    // remains the normal after slope and yaw, matching the shared stock convention.
    const polygon = points.map((point) => {
      const [x, , z] = sub(point, origin);
      return [cx * x + cz * z, cx * z - cz * x] as const;
    });
    const u = polygon.map((p) => p[0]),
      v = polygon.map((p) => p[1]);
    const left = Math.min(...u),
      right = Math.max(...u),
      back = Math.min(...v),
      front = Math.max(...v);
    const rectangle = polygon.every(
      ([a, b]) => Math.min(a - left, right - a) < 1e-6 && Math.min(b - back, front - b) < 1e-6,
    );
    // A broad flat oculus needs more strips than a short drum facet. Bound
    // subdivision per polygon, including the wide end of a cone generator.
    const count = rectangle ? 1 : Math.min(12, Math.ceil((right - left) / 1.6));
    for (let j = 0; j < count; j++) {
      const a = left + ((right - left) * j) / count,
        b = left + ((right - left) * (j + 1)) / count;
      let low = Infinity,
        high = -Infinity;
      for (let i = 0; i < polygon.length; i++) {
        const [s, t] = polygon[i] as readonly [number, number];
        const [e, f] = polygon[(i + 1) % polygon.length] as readonly [number, number];
        if (s >= a - 1e-8 && s <= b + 1e-8) {
          low = Math.min(low, t);
          high = Math.max(high, t);
        }
        // Intersect both strip cuts with the polygon. A horizontal edge in
        // station space contributes its endpoints in the branch above.
        for (const cut of [a, b])
          if (cut > Math.min(s, e) && cut < Math.max(s, e)) {
            const cross = t + ((f - t) * (cut - s)) / (e - s);
            low = Math.min(low, cross);
            high = Math.max(high, cross);
          }
      }
      const at = (a + b) / 2,
        mid = (low + high) / 2;
      // Extruding the tile down the vertical by gauge gives a normal
      // thickness gauge*cos and a tangential displacement gauge*sin.
      out.push({
        id,
        orientation,
        center: [
          origin[0] + at * cx - mid * cz,
          origin[1] + slope * at - gauge / 2,
          origin[2] + at * cz + mid * cx,
        ],
        size: [(b - a) / cos + gauge * Math.sin(angle), gauge * cos, high - low],
      });
    }
  }
  return out;
}
