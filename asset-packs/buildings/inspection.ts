import { applyPose, rotateVector, type GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Draft, Shape, V } from "./houses/draft";
import { budget, mesh, type StockSection } from "./houses/mesh";

/** A mill section lives in the member's cross plane. A tangent fillet also
 * supplies a unit radial normal; a rebate edge deliberately keeps a crease. */
type Station = readonly [u: number, v: number, nu?: number, nv?: number];
type Axis = 0 | 1 | 2;

/** @param a - Half width of the grip, metres.
 * @param b - Half thickness, metres.
 * @param ultra - Use three chords instead of one on each quarter circle.
 * @returns Counterclockwise loop with tangent normals at both ends of
 * each fillet. Leave a flat crown and underside for the post contacts.
 * The radius is 40% of the narrow dimension on a formed handrail. */
function grip(a: number, b: number, ultra: boolean): Station[] {
  const radius = 0.8 * Math.min(a, b);
  const count = ultra ? 3 : 1;
  const points: Station[] = [];
  for (const corner of [0, 1, 2, 3]) {
    const x = (corner === 0 || corner === 3 ? 1 : -1) * (a - radius);
    const y = (corner < 2 ? 1 : -1) * (b - radius);
    for (let k = 0; k <= count; k++) {
      const theta = (corner + k / count) * Math.PI * 0.5;
      const u = Math.cos(theta),
        v = Math.sin(theta);
      points.push([x + u * radius, y + v * radius, u, v]);
    }
  }
  return points;
}

/** @param a - Half the breadth across the sash, metres.
 * @param b - Half depth from rear face to exterior, metres.
 * @param ultra - Insert an actual raised glazing bead with two shoulders.
 * @returns CCW cross-section: trim only the exposed arrises. The solid
 * rear and the middle of both cheeks remain in contact with the pane.
 * The 18 mm rebate cap prevents a deep masonry jamb becoming a cornice. */
function bead(a: number, b: number, ultra: boolean): Station[] {
  const h = Math.min(0.018, b * 0.44, a * 0.64);
  const r = Math.min(h, 0.38 * a);
  return [
    [-a, -b],
    [a, -b],
    [a, b - h],
    ...(ultra
      ? ([
          [a - r * 0.38, b - h * 0.58],
          [a - r * 1.22, b - h * 0.58],
          [a - r * 1.22, b - h * 0.27],
          [a - r * 1.52, b],
          [-a + r * 1.52, b],
          [-a + r * 1.22, b - h * 0.27],
          [-a + r * 1.22, b - h * 0.58],
          [-a + r * 0.38, b - h * 0.58],
        ] satisfies Station[])
      : ([
          [a - r, b],
          [-a + r, b],
        ] satisfies Station[])),
    [-a, b - h],
  ];
}

/** @param a - Half height of the ledge.
 * @param b - Half depth of the ledge. +v points toward the street.
 * @param ultra - Use the lower drip step and a softened front lip.
 * @returns Weathered section. Slope the outer half only so the interior
 * glass seat remains flush. Limit the outward fall to a quarter of the
 * half-height on thin sills; 1:10 is a visual slope, not a drainage sim. */
function sill(a: number, b: number, ultra: boolean): Station[] {
  const fall = Math.min(a * 0.25, b * 0.1);
  const lip = Math.min(a * 0.32, b * 0.2);
  const loop: Station[] = [
    [-a, -b],
    [a, -b],
    [a, 0],
    [a - fall, b - lip],
  ];
  if (ultra) loop.push([a - fall - lip * 0.25, b - lip * 0.45]);
  loop.push([a - fall - lip, b], [-a + lip, b]);
  if (ultra) loop.push([-a + lip * 0.4, b - lip * 0.45], [-a + lip * 0.4, b - lip]);
  loop.push([-a, b - lip * 1.4]);
  return loop;
}

/** @param axis - Local span along which stock is extruded.
 * @param u - Section breadth. @param v - Section depth. @param along - Run.
 * @returns Right-handed stock coordinates. u × v = run, including for a
 * vertical jamb; reflect u, never v, so +Z remains the outer bead face. */
function axes(axis: Axis, u: number, v: number, along: number): V {
  return axis === 0 ? [along, u, v] : axis === 1 ? [-u, along, v] : [u, v, along];
}

/** @param axis - Span in the unrotated stock. @param length - Full run.
 * @param loop - CCW section, star-shaped about the centre of the stock.
 * @returns A closed swept solid for the ordinary per-finish writer, not a
 * second material, overlay or entity. Each strip needs four vertices. Both
 * caps use a central fan with the seam repeated; a fan from a corner could
 * bridge a recessed shoulder. Two strip and two cap triangles per station. */
function section(axis: Axis, length: number, loop: readonly Station[]): StockSection {
  const n = loop.length;
  return {
    vertices: 6 * n + 4,
    indices: 12 * n,
    emit(pose, patch) {
      /** @param t - Signed station along the member.
       * @returns A closed ring in asset metres, retaining the original roof
       * slope / facade yaw and centre instead of guessing from world axes. */
      const ring = (t: number) => loop.map(([u, v]) => applyPose(axes(axis, u, v, t), pose));
      const low = ring(-length / 2),
        high = ring(length / 2);
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const [u, v, nx, ny] = loop[i] as Station;
        const [x, y, mx, my] = loop[j] as Station;
        const size = Math.hypot(x - u, y - v);
        // In a CCW loop the exterior is to the right of the tangent.
        const normal = rotateVector(axes(axis, (y - v) / size, (u - x) / size, 0), pose.rotation);
        let tangent: V[] | undefined;
        if (nx !== undefined && ny !== undefined && mx !== undefined && my !== undefined) {
          const a = rotateVector(axes(axis, nx, ny, 0), pose.rotation);
          const b = rotateVector(axes(axis, mx, my, 0), pose.rotation);
          tangent = [a, b, b, a];
        }
        patch([low[i] as V, low[j] as V, high[j] as V, high[i] as V], normal, false, tangent);
      }
      for (const sign of [-1, 1]) {
        const ends = sign < 0 ? low : high;
        const center = applyPose(axes(axis, 0, 0, (sign * length) / 2), pose);
        patch(
          [center, ...ends, ends[0] as V],
          rotateVector(axes(axis, 0, 0, sign), pose.rotation),
          sign < 0,
        );
      }
    },
  };
}

/** @param s - One actual, visible stock member after cutting the survey.
 * @param ultra - Select moulded or eased sections. @returns Optional closed
 * replacement within the original oriented bounds. Sheet LODs, glass, wall
 * piers and non-joinery are never subdivided or assigned synthetic owners. */
function profile(s: Shape, ultra: boolean): StockSection | undefined {
  if (s.points || s.finish === "glass" || s.finish === "wall") return;
  const [x, y, z] = s.size;
  switch (s.type) {
    case "Handrail": {
      // Inclined beams already store their length on +X. Balcony returns
      // can instead be full-depth boxes; sweep those along local Z.
      const axis = z > x && z > y ? 2 : y > x ? 1 : 0;
      return section(
        axis,
        s.size[axis],
        grip((axis === 0 ? y : x) / 2, (axis === 2 ? y : z) / 2, ultra),
      );
    }
    case "WindowSill":
      return section(0, x, sill(y / 2, z / 2, ultra));
    case "DoorFrame":
    case "WindowFrame":
    case "Mullion":
    case "Transom":
      return section(x >= y ? 0 : 1, Math.max(x, y), bead(Math.min(x, y) / 2, z / 2, ultra));
    default:
      return;
  }
}

/** @param d - One clipped inspection survey, before appearance or damage.
 * @param quality - Independent worker request. @returns Real typed batches
 * plus the effective tier. Never inflate World, compact sheet stock or
 * distance LODs. Restrict tall designs to street-level detail before falling
 * back to surveyed boxes, so a 100-storey tower cannot exhaust the viewer. */
export function inspectJoinery(d: Draft, quality: GalleryGeometryQuality = "standard") {
  if (!d.level && (quality === "high" || quality === "ultra")) {
    // At most 6 MiB of extra planned buffers. Charge every index as
    // Uint32, including the pre-existing stock, before a batch can widen.
    const limit = Math.min(6 * 1024 * 1024, 64 * 1024 * 1024 - budget(d).maxBytes);
    // Preserve both sides of the street and all repeated wings equally,
    // never prioritise whichever limb happened to be emitted first.
    for (const ceiling of [Infinity, 12, 4]) {
      let bytes = 0;
      const profiles = new Map<Shape, StockSection>();
      for (const s of d.shapes) {
        if (s.center[1] > ceiling) continue;
        const part = profile(s, quality === "ultra");
        if (!part) continue;
        bytes += (part.vertices - 24) * 24 + (part.indices - 36) * 4;
        if (bytes > limit) break;
        profiles.set(s, part);
      }
      if (bytes > limit) continue;
      if (!profiles.size) break;
      const tier = quality === "ultra" ? "Ultra" : "High";
      return {
        batches: mesh(d, undefined, profiles),
        facts: {
          Geometry: Number.isFinite(ceiling)
            ? tier + " · street ≤ " + String(ceiling) + " m"
            : tier,
          "Profiled members": profiles.size,
        },
      };
    }
  }
  const geometry =
    d.level === 2
      ? "Shared · Far"
      : d.level === 1
        ? "Shared · Mid"
        : quality === "ultra" || quality === "high"
          ? "Standard · stock only"
          : "Shared · Eco / Standard";
  return { batches: mesh(d), facts: { Geometry: geometry } };
}
