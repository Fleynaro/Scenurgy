import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { cross, dot, joinTolerance, sub, validPort } from "../../core";
import type { Point, RouteFrame, RoutePort } from "../../core";
import { checkRoadJoin } from "../../roadway";
import { clip } from "../../core/clip";
import { verifyRailEdges } from "../witness";

/** The same numeric test applies to individual renders and transferred
 * contact soups. A portal or source recipe alone is never sufficient. */
interface Product {
  readonly meshes: readonly GalleryMesh[];
  readonly contact: Float32Array;
  readonly ports: readonly RoutePort[];
}
/** Survey dimensions in the level rail frame, in metres. lo/hi measure
 * along track about the crossing station, not about a nominal symmetric road. */
export interface CrossingSurvey {
  /** Local +Z along rail, +X from west to east, zero at the tread plane. */
  readonly datum: RouteFrame;
  /** Positive lateral limit; landing planes are at ±toe. */
  readonly toe: number;
  /** Lesser and greater extent along Z, relative to the station. */
  readonly lo: number;
  readonly hi: number;
  /** Inside-to-inside distance, not the rail centre spacing. */
  readonly gauge: number;
  /** Width of each horizontal running surface. */
  readonly head: number;
  /** Requested width of each of four independent recesses. */
  readonly gap: number;
  /** Positive depth to test below the contact plane. */
  readonly depth: number;
}
type Member = "through" | "deck" | "west" | "east";
type Interval = readonly [number, number];
// The common 0.1 mm tolerance bounds Float32 reconstruction, including
// rotated local origins. Clip open intervals just inside this boundary.
const tol = joinTolerance;
/** @param spans - Actual top edges at the plane. @param survey - Full
 * width demanded at that end. @returns Largest unresolved gap, including
 * the first and last boundary. Adjacent lanes can triangulate differently. */
function uncovered(spans: Interval[], survey: CrossingSurvey) {
  spans.sort((a, b) => a[0] - b[0]);
  let worst = 0,
    edge = survey.lo;
  for (const [left, right] of spans) {
    worst = Math.max(worst, left - edge);
    edge = Math.max(edge, right);
  }
  return Math.max(worst, survey.hi - edge);
}
/** @param owner - Which of the four independent assemblies owns the faces.
 * @param product - Indexed optical ranges and triangle soup.
 * @param s - Requested spatial corridor. @param physical - Select the static
 * soup, not render annotations. @returns The worst uncovered seam interval.
 * Cropping in all three dimensions prevents a single large triangle from
 * bridging a void with none of its own corners inside the recess. */
function measure(owner: Member, product: Product, s: CrossingSurvey, physical: boolean) {
  const { datum, toe, gauge, head, gap, depth } = s;
  const sides: Record<"west" | "east", Interval[]> = { west: [], east: [] };
  const inner = gauge / 2,
    outer = inner + head;
  const apertures: Interval[] = [
    [inner - gap, inner],
    [outer, outer + gap],
    [-inner, -inner + gap],
    [-outer - gap, -outer],
  ];
  const heads = { left: 0, right: 0 };
  let area = 0;
  const faces = (data: Float32Array, indices?: Uint16Array | Uint32Array) => {
    const n = indices?.length ?? data.length / 3;
    if (n % 3 || !n) throw new RangeError("Incomplete crossing triangle buffer");
    const point = (i: number): Point => {
      const j = 3 * (indices ? (indices[i] ?? NaN) : i);
      const v = sub([data[j] ?? NaN, data[j + 1] ?? NaN, data[j + 2] ?? NaN], datum.center);
      if (!v.every(Number.isFinite)) throw new RangeError("Invalid crossing vertex");
      return [dot(v, datum.right), dot(v, datum.up), dot(v, datum.forward)];
    };
    for (let i = 0; i < n; i += 3) {
      const a = point(i),
        b = point(i + 1),
        c = point(i + 2);
      const high = Math.max(a[1], b[1], c[1]);
      if (high <= -depth + tol) continue;
      if (owner === "west" || owner === "east") {
        if (
          owner === "west"
            ? Math.max(a[0], b[0], c[0]) > -toe + tol
            : Math.min(a[0], b[0], c[0]) < toe - tol
        )
          throw new RangeError("Approach intrudes into the crossing");
      } else if (
        Math.min(a[2], b[2], c[2]) < s.hi - tol &&
        Math.max(a[2], b[2], c[2]) > s.lo + tol
      ) {
        let polygon = clip([a, b, c], (v) => v[1] + depth - tol);
        polygon = clip(polygon, (v) => v[2] - s.lo - tol);
        polygon = clip(polygon, (v) => s.hi - v[2] - tol);
        if (polygon.length) {
          const xs = polygon.map((v) => v[0]),
            l = Math.min(...xs),
            r = Math.max(...xs);
          const blocks = ([lo, hi]: Interval) => l < hi - tol && r > lo + tol;
          if (apertures.some(blocks)) throw new RangeError("Blocked flangeway: " + owner);
          if (owner === "through") {
            // It is not enough to leave a hole where the two running
            // surfaces should be. Integrate each real upward ribbon inside
            // the cut, independently of its local station sampling.
            const positive = l >= inner - tol && r <= outer + tol;
            const negative = l >= -outer - tol && r <= -inner + tol;
            if (!positive && !negative) throw new RangeError("Unexpected detail inside insert");
            if (Math.max(Math.abs(a[1]), Math.abs(b[1]), Math.abs(c[1])) <= tol) {
              // The signed shoelace sum in (Z,X), not (X,Z), has
              // positive sign on a top face in this Y-up basis.
              let twice = 0;
              let prev = polygon.at(-1);
              for (const v of polygon) {
                if (prev) twice += prev[2] * v[0] - prev[0] * v[2];
                prev = v;
              }
              heads[positive ? "right" : "left"] += Math.max(0, twice / 2);
            }
          }
          if (owner === "deck" && (blocks([inner, outer]) || blocks([-outer, -inner])))
            throw new RangeError("Crossing covers a running head");
        }
      }
      if (owner === "through") continue;
      const normal = cross(sub(b, a), sub(c, a));
      // An upward normal cosine above 0.8 excludes fascias and caps.
      if (normal[1] <= 0.8 * Math.hypot(...normal)) continue;
      if (owner === "deck" && Math.max(Math.abs(a[1]), Math.abs(b[1]), Math.abs(c[1])) <= tol)
        area += normal[1] / 2;
      for (const [u, v] of [
        [a, b],
        [b, c],
        [c, a],
      ] as const) {
        if (Math.max(Math.abs(u[1]), Math.abs(v[1])) > tol) continue;
        for (const side of ["west", "east"] as const) {
          const x = side === "west" ? -toe : toe;
          if (Math.max(Math.abs(u[0] - x), Math.abs(v[0] - x)) <= tol)
            sides[side].push([Math.min(u[2], v[2]), Math.max(u[2], v[2])]);
        }
      }
    }
  };
  if (physical) faces(product.contact);
  else for (const mesh of product.meshes) faces(mesh.positions, mesh.indices);
  if (owner === "through") {
    const span = s.hi - s.lo - 2 * tol;
    if (Object.values(heads).some((area) => Math.abs(area - span * head) > tol * (span + head)))
      throw new RangeError("Incomplete running head through crossing");
    return 0;
  }
  if (owner === "deck") {
    // The insert excludes two solid heads and one void on each side.
    const expected = (2 * toe - 2 * head - 4 * gap) * (s.hi - s.lo);
    if (Math.abs(area - expected) > tol * (2 * toe + s.hi - s.lo) * 2)
      throw new RangeError("Incomplete insert bearing area");
  }
  const uncoveredWidth = Math.max(
    ...(["west", "east"] as const).map((side) =>
      owner === "deck" || side === owner ? uncovered(sides[side], s) : 0,
    ),
  );
  if (!(uncoveredWidth <= tol)) throw new RangeError("Missing top edge on " + owner);
  return uncoveredWidth;
}
/** @param members - Actual residents, immutable except their backing buffers.
 * @param survey - The required level crossing corridor.
 * @returns External rail error and largest transverse gap in metres.
 * Failure throws before returning any assembled proposal. The survey is
 * local: it does not authorize train movements or general route clearance. */
export function verifyLevelCrossing(
  members: Readonly<Record<Member, Product>>,
  survey: CrossingSurvey,
) {
  const { through, deck } = members;
  const { datum, toe, lo, hi, gap, head, depth, gauge } = survey;
  if (
    !validPort({ ...datum, id: "datum", surface: "rail", width: 2 * toe }) ||
    ![lo, hi, gap, head, depth, gauge].every(Number.isFinite) ||
    !(
      lo < 0 &&
      hi > 0 &&
      gap > 2 * tol &&
      depth > 2 * tol &&
      head > 0 &&
      gauge > 2 * gap &&
      gauge / 2 + gap + head < toe
    )
  )
    throw new RangeError("Invalid crossing survey");
  const railError = verifyRailEdges(through, through.ports);
  const end = (r: Product, id: string) => r.ports.filter((p) => p.id.split(".")[0] === id);
  for (const [arm, first, last] of [
    ["west", "end", "start"],
    ["east", "start", "end"],
  ] as const) {
    const match = checkRoadJoin(end(members[arm], first), end(deck, last));
    if (!match.ok) throw new RangeError(match.reason);
  }
  let edgeGap = 0;
  for (const name of ["through", "deck", "west", "east"] as const) {
    for (const physical of [false, true])
      edgeGap = Math.max(edgeGap, measure(name, members[name], survey, physical));
  }
  return { railError, edgeGap, clearance: survey.gap, clearDepth: survey.depth };
}
