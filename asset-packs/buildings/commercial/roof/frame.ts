import type { Draft, Finish, V } from "../../houses/draft";
import { edges, place, type Point } from "../../apartments/massing";
import type { Well } from "../../apartments/interior/plan";
import type { Commercial } from "../parameters";

/** Local frame shared by the roof skin, terrace fittings and the fixtures at its apex. */
export interface Frame {
  /** Wing-local XZ centre in metres. */ readonly centre: Point;
  /** Yaw of the horizontal axes in radians. */ readonly yaw: number;
  /** Bare slab elevation. */ readonly y: number;
  /** Plan available for a similar polygonal crown. */ readonly polygon: readonly Point[];
  /** Half spans of the clear rectangular seat, before allocating equipment. */ readonly half: Point;
  /** Depth reserved on the positive local Z edge for plant and solar collectors. */ readonly service: number;
  /** Fitted half spans of a rectangular or elliptical enclosure. */ readonly span: Point;
  /** Inscribed radius of the smaller of the polygon and the rectangular seat. */ readonly radius: number;
  /** @param u - Lateral offset. @param y - Absolute elevation. @param v - Forward offset.
   * @returns A point in wing axes. All three quantities are in metres. */
  readonly point: (u: number, y: number, v: number) => V;
}

/** @param ring - Ordered clockwise slab, convex and free of coincident edges.
 * @returns Area centroid by signed triangle moments about the origin. Each triangle
 * (0, a, b) contributes cross(a,b) / 2 times its centroid (a+b) / 3. A plain vertex
 * average would bias the result towards closely sampled portions of curved walls. */
function centroid(ring: readonly Point[]): Point {
  let twiceArea = 0,
    x = 0,
    z = 0;
  for (const [a, b] of edges(ring)) {
    const k = a[0] * b[1] - a[1] * b[0];
    twiceArea += k;
    x += k * (a[0] + b[0]);
    z += k * (a[1] + b[1]);
  }
  if (!(twiceArea < 0)) throw Error("Expected a clockwise commercial roof");
  return [x / (3 * twiceArea), z / (3 * twiceArea)];
}

/** @param p - Validated controls for this tower.
 * @param ring - Terminal inner wall polygon in the wing frame.
 * @param well - If present, the unrotated atrium uses the protected circulation axes.
 * @returns A fitted plan. The parapet is outside the inner wall line. All upper
 * footings and the equipment strip must remain on the inside of that same line. */
export function fit(p: Commercial, ring: readonly Point[], well?: Well): Frame {
  const [a, b] = ring;
  if (!a || !b) throw Error("Missing roof edge");
  // Shaft axes stay fixed while the envelope twists. Place plant on the public
  // (+Z) half of the deck, opposite the court, and keep the mast above the lobby.
  const centre: Point = well ? [0, 0] : centroid(ring);
  // A hull starts at its leftmost point, which need not lie on the front
  // wall. Align with the longest uninterrupted run. Equivalent quarter turns
  // choose the axis pointing most nearly towards the +Z approach.
  const [[x, z], [u, v]] = edges(ring).reduce((best, edge) => {
    const length = ([[t, s], [i, j]]: readonly [Point, Point]) => Math.hypot(t - i, s - j);
    return length(edge) > length(best) ? edge : best;
  });
  const angle = Math.atan2(z - v, u - x);
  const yaw = well ? 0 : angle - (Math.round((2 * angle) / Math.PI) * Math.PI) / 2;
  const local = ring.map(([x, z]) => place([x - centre[0], z - centre[1]], -yaw, [0, 0]));
  const w = Math.max(...local.map(([x]) => Math.abs(x)));
  const bFront = Math.max(...local.map(([, z]) => z));
  const h = Math.max(bFront, ...local.map(([, z]) => -z));
  let box = 1,
    oval = 1,
    r = Infinity;
  // The support of an axis-aligned box on a unit normal n is the 1-norm
  // of (w*nx, h*nz). For an ellipse use its 2-norm. Intersect all the scale
  // bounds once. This even accommodates a long thin lens on a displaced wing.
  for (const [[x, z], [u, v]] of edges(local)) {
    const length = Math.hypot(u - x, v - z);
    const nx = (z - v) / length,
      nz = (u - x) / length;
    const distance = x * nx + z * nz;
    if (!(distance > 0)) throw Error("Missing commercial roof bearing");
    box = Math.min(box, distance / (Math.abs(w * nx) + Math.abs(h * nz)));
    oval = Math.min(oval, distance / Math.hypot(w * nx, h * nz));
    r = Math.min(r, distance);
  }
  // Leave 3% for perimeter joints. A fully developed terrace takes another
  // fifth of the radius. A services strip is never deeper than 2.8 m or 28%
  // of the available half-span so the centre stays clear on a pinched roof.
  const reserve = 0.97 - 0.2 * p.rooftopTerrace;
  const half: Point = [w * box * reserve, h * box * reserve];
  const service = p.plant || p.solar ? Math.min(2.8, half[1] * 0.28) : 0;
  const limit = service ? half[1] - service : Infinity;
  // A zero spread still selects the requested family. Its base contracts to
  // a central 45% pavilion. Full spread reaches the reserved ledge.
  const spread = 0.45 + 0.55 * p.crownSpan;
  const scale = spread * Math.min(reserve, limit / bFront);
  const polygon = ring.map(
    ([x, z]): Point => [centre[0] + scale * (x - centre[0]), centre[1] + scale * (z - centre[1])],
  );
  const ratio = spread * Math.min((p.roof === "dome" ? oval : box) * reserve, limit / h);
  const span: Point = [w * ratio, h * ratio];
  return {
    centre,
    yaw,
    half,
    service,
    span,
    polygon,
    radius: Math.min(r * scale, ...span),
    y: p.storeyHeight * p.floors,
    point(u, y, v) {
      const [x, z] = place([u, v], yaw, centre);
      return [x, y, z];
    },
  };
}

/** @param d - Output stock for one LOD.
 * @param parent - Owning assembly or structural component.
 * @param type - Registered class and local suffix of this continuous member.
 * @param finish - Physical surface role.
 * @param path - Clockwise centre line.
 * @param y - Elevation in metres.
 * @param height - Vertical section in metres.
 * @param width - Horizontal breadth in metres.
 * @param solid - Require contact along this member, e.g. a parapet.
 * @param key - Optional address when two distinct rings share a physical type.
 * All bends share one identity, regardless of how many facets describe an arc. */
export function rim(
  d: Draft,
  parent: string,
  type: string,
  finish: Finish,
  path: readonly Point[],
  y: number,
  height: number,
  width: number,
  solid = false,
  key = type,
) {
  for (const [[x, z], [u, v]] of edges(path))
    d.beam(parent + "." + key, type, finish, [x, y, z], [u, y, v], height, width, {
      parent,
      solid,
    });
}

/** @param d - Output draft.
 * @param owner - Existing roof assembly.
 * @param y - Top of the slab.
 * @param well - Real through-hole cut by the slab builder.
 * Fit individually addressable flush panes and a structural glazing grid.
 * The 60 mm glass bears at the edge of the metal bars. Their deeper webs
 * are visible from below. No solid backing plate occludes the atrium. */
export function skylight(d: Draft, owner: string, y: number, well: Well) {
  const { x0, x1, z0, z1 } = well;
  const width = x1 - x0,
    depth = z1 - z0,
    x = (x0 + x1) / 2,
    z = (z0 + z1) / 2;
  if (!(width > 0 && depth > 0)) throw Error("Empty atrium aperture");
  const parent = owner + ".skylight";
  d.group(parent, "Skylight", [x, y, z], owner);
  // A nominal 2.4 m module resolves to at most 24 panes on large courts.
  // Retain pane identities and the framing at every distance.
  const nx = Math.min(6, Math.ceil(width / 2.4)),
    nz = Math.min(4, Math.ceil(depth / 2.4));
  const dx = width / nx,
    dz = depth / nz;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      d.box(
        parent + ".p" + String(i) + "z" + String(j),
        "SkylightPane",
        "glass",
        [x0 + (i + 0.5) * dx, y - 0.03, z0 + (j + 0.5) * dz],
        [dx, 0.06, dz],
        { parent, solid: true },
      );
    }
  for (let i = 0; i <= nx; i++)
    d.box(
      parent + ".x" + String(i),
      "SkylightFrame",
      "metal",
      [x0 + i * dx, y - 0.06, z],
      [0.09, 0.18, depth + 0.18],
      { parent },
    );
  for (let i = 0; i <= nz; i++)
    d.box(
      parent + ".z" + String(i),
      "SkylightFrame",
      "metal",
      [x, y - 0.04, z0 + i * dz],
      [width + 0.18, 0.15, 0.09],
      { parent },
    );
}
