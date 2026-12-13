import type { SiteFrontage } from "./frontage";
import { frontierSide } from "../../site/frontier";
import type { Cell, SitePlacement } from "../../site/model";
import type { FoundationCut } from "../../site/regions/page-seam";
import { clip } from "./half-space";
import { siteSurfaceBehavior } from "./index";
import type { SiteMesh, SitePoint, Stock } from "./stream";

/** @param mesh - Original signed sink (also the independent stock observer).
 * @param cut - Sole directed seam derived from the integer foundation.
 * @param cell - The requested page, never a new owner or placement.
 * @param pitch - Verified metric station spacing. @param item - Sole owner.
 * @param opening - Installer-bound threshold membership for a lateral cut.
 * @returns A lossless half-space sink for an installed rigid building.
 * Both pages evaluate the exact same stock in HOME coordinates. The only
 * change on the peer is an integer-page translation AFTER clipping. There
 * is no per-page seed, new cut wall, doubled coplanar face or proxy hull. */
export function splitStock(
  mesh: Pick<SiteMesh, "face" | "detail">,
  cut: FoundationCut,
  cell: Cell,
  pitch: number,
  item: SitePlacement,
  opening?: SiteFrontage,
) {
  const axis = cut.axis === 0 ? 0 : 2;
  const lateral = axis === 0 ? 2 : 0;
  const peer = cell[cut.axis] === cut.peer[cut.axis];
  const page = peer ? cut.peer : cut.home;
  if (cell[0] !== page[0] || cell[1] !== page[1]) throw Error("Wrong signed foundation page");
  const bound = cut.step * (frontierSide / 2) * pitch;
  const delta = peer ? -2 * bound : 0;
  const translate = (p: SitePoint): SitePoint =>
    axis === 0 ? [p[0] + delta, p[1], p[2]] : [p[0], p[1], p[2] + delta];
  let bearing = false;
  let entry = false;
  let mouth = false;
  if (cut.side && opening?.kind !== "door") throw Error("Missing signed native opening");
  const sink: Stock["mesh"] = {
    detail: mesh.detail,
    face(owner, part, material, tint, points, normals, tints, approach) {
      if (owner !== item.id || tints || (normals && normals.length !== points.length))
        throw Error("Unsupported signed native fragment");
      let lo = Infinity,
        hi = -Infinity;
      for (const p of points) {
        const v = cut.step * (p[axis] - bound);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      if (approach) {
        // The entire certified approach, not just its centre, is on
        // the assigned entry page. No diagonal wing may straddle the cut.
        if ((cut.side ? hi >= -1e-4 : lo <= 0) || points.length !== 4)
          throw Error("Foundation seam through native approach");
        entry = true;
      } else if (points.length !== 3) throw Error("Expected native triangle");
      if (cut.side && opening?.member(part)) {
        if (hi >= -1e-4) throw Error("Foundation seam through native entrance");
        mouth = true;
      }
      // All vertices on the boundary: keep the oriented triangle once, at home.
      if ((peer && hi <= 0) || (!peer && lo >= 0 && hi > 0)) return;
      if (lo >= 0 || hi <= 0) {
        mesh.face(owner, part, material, tint, peer ? points.map(translate) : points, normals);
        return;
      }
      // A triangle crossing one plane has at most four corners on either side.
      // Retain the order from the source facet and interpolate its shading field.
      const cuts = new Map<SitePoint, SitePoint>();
      const polygon = clip(points, axis, bound, peer === (cut.step === 1), (a, b, t, q) => {
        if (!normals) return;
        const u = normals[points.indexOf(a)],
          v = normals[points.indexOf(b)];
        if (!u || !v) throw Error("Missing signed stock normal");
        const x = u[0] + (v[0] - u[0]) * t,
          y = u[1] + (v[1] - u[1]) * t,
          z = u[2] + (v[2] - u[2]) * t;
        const length = Math.hypot(x, y, z);
        if (!(length > 1e-9)) throw Error("Indeterminate signed stock normal");
        cuts.set(q, [x / length, y / length, z / length]);
      });
      const shading =
        normals &&
        polygon.map((p) => {
          const n = cuts.get(p) ?? normals[points.indexOf(p)];
          if (!n) throw Error("Missing clipped normal");
          return n;
        });
      let first = Infinity,
        last = -Infinity;
      const output = polygon.map((p) => {
        if (points.includes(p) && p[axis] !== bound) return peer ? translate(p) : p;
        first = Math.min(first, p[lateral]);
        last = Math.max(last, p[lateral]);
        // Snap only mathematically new intersections to +/- the exact cut.
        return axis === 0
          ? ([bound + delta, p[1], p[2]] as const)
          : ([p[0], p[1], bound + delta] as const);
      });
      // A grading square, facade shadow, cantilever or the landing itself is
      // NOT a foundation. Require a real solid, grade-level horizontal facet
      // to continue at least ten centimetres into each page across a metre of
      // seam. Both independently regenerated halves must witness the same cut.
      if (
        !bearing &&
        lo <= -0.1 &&
        hi >= 0.1 &&
        last - first >= 1 &&
        siteSurfaceBehavior(material, part).solid &&
        points.every(
          (p) =>
            Math.abs(p[1] - item.y) <= 0.35 && Math.abs(p[1] - (points[0]?.[1] ?? Infinity)) < 1e-6,
        )
      )
        bearing = true;
      mesh.face(owner, part, material, tint, output, shading);
    },
  };
  return {
    sink,
    check: () => {
      if (!entry || !bearing || (cut.side && !mouth))
        throw Error("No native bearing across directed foundation seam");
    },
  };
}
