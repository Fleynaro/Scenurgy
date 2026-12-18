import { cross, shift, sub, type Point } from "../../core/index";
import type { RouteSkin } from "../../core/skin";
import { solveCurbReturn, type ReturnMouth } from "./curb-return";
import { bayCutter } from "./motor-bands";

type Cut = NonNullable<ReturnType<typeof bayCutter>>;
type ReturnArc = NonNullable<ReturnType<typeof solveCurbReturn>>;
export interface SlipCorner {
  readonly cuts: ReturnArc["cuts"];
  readonly island: readonly Point[];
  readonly cutter: Cut;
  readonly circle: Point;
  readonly radius: number;
  /** Conservative clear motor width between both curbs, in metres. */
  readonly laneWidth: number;
}

const up: Point = [0, 1, 0];
const area = (p: Point, q: Point, r: Point) => cross(sub(q, p), sub(r, p))[1];
const length = (p: Point) => Math.hypot(p[0], p[2]);
const lerp = (a: Point, b: Point, t: number) => shift(a, sub(b, a), t);

/** The distance to the finite segment, not the infinite tangent line. At each
 * end the turning lane merges into the surveyed existing outside driving lane. */
function pointSegment(p: Point, a: Point, b: Point) {
  const d = sub(b, a), v = sub(p, a);
  const t = Math.max(0, Math.min(1, (v[0]*d[0] + v[2]*d[2]) / (d[0]*d[0] + d[2]*d[2])));
  return length(sub(p, lerp(a, b, t)));
}

/** Both surveyed lines are disjoint by winding/containment. Their closest
 * planar points therefore include an endpoint, even for skewed corners. */
function clearance(a: Point, b: Point, c: Point, d: Point) {
  return Math.min(pointSegment(a, c, d), pointSegment(b, c, d),
    pointSegment(c, a, b), pointSegment(d, a, b));
}

/** The two active carriageways are unchanged. Move the island 30 cm away
 * from both unsplit lane edges, into space outside the two straight lanes.
 * Choose a bevelled wedge which stays inside the actual curved apron and
 * leaves at least 3.55 m of continuous passage outside the island. */
export function fitSlipCorner(centre: Point, outward: ReturnMouth, inward: ReturnMouth): SlipCorner | undefined {
  if (outward.lanes < 4 || inward.lanes !== 2) return;
  const arc = solveCurbReturn(centre, outward, inward, 15.4);
  if (!arc || arc.radius < 11.5) return;
  const { cuts, miter, firstAxis: u, nextAxis: v } = arc;
  const kerb = [outward.cut.inner, ...cuts.map(p => p.inner), inward.cut.inner];
  // The return starts/ends some distance outside each straight-road mitre.
  // The six-point island is wholly between the two limbs and the actual
  // chorded kerb (used by collision at every geometry LOD).
  const root = shift(shift(miter, u, .46), v, .46);
  const sign = Math.sign(area(centre, kerb[0]!, kerb.at(-1)!));
  if (!sign) return;
  // The road-side perimeter arc bulges towards the centre; test the actual
  // fan sectors, per point, instead of assuming that fan is convex.
  const inside = (p: Point) => kerb.slice(1).some((b, i) => {
    const a = kerb[i]!;
    return Math.min(sign*area(centre, a, p), sign*area(a, b, p), sign*area(b, centre, p)) >= -1e-7;
  });
  const minimum = 3.55;
  const longest = Math.min(5.8, (arc.radius - 6) * .68);
  for (const factor of [1, .84, .70, .56]) {
    const reach = longest * factor;
    if (reach < 2.75) continue;
    const tips = [root, shift(root, u, reach), shift(root, v, reach * .88)];
    if (area(tips[0]!, tips[1]!, tips[2]!) < 0) tips.reverse();
    const island = tips.flatMap((p, i) => [
      lerp(p, tips[(i + 2) % 3]!, .14),
      lerp(p, tips[(i + 1) % 3]!, .14),
    ]);
    if (island.some((p, i) => [p, lerp(p, island[(i + 1) % island.length]!, .5)]
      .some(q => !inside(q)))) continue;
    const gap = Math.min(...island.flatMap((p, i) => kerb.slice(1)
      .map((b, j) => clearance(p, island[(i + 1) % island.length]!, kerb[j]!, b))));
    // Keep a gap to both native outer road curb and the curved passing path;
    // a few extra millimetres are lost to bevels and Float32 packing.
    if (!(gap >= minimum)) continue;
    const cutter = bayCutter(island);
    if (cutter) return { cuts, island, cutter, circle: arc.circle, radius: arc.radius,
      laneWidth: Math.floor(gap * 100) / 100 };
  }
  return undefined;
}

/** Paint a short dotted lane boundary tangent to the surveyed physical lane.
 * It leaves the unchanged zebra and both merge tails alone. The paint is
 * optical stock only; the aisle clearance is still certified without it. */
export function addSlipGuide(skin: RouteSkin, id: string, c: SlipCorner, stripe: number) {
  const angle = (p: Point) => Math.atan2(p[0]-c.circle[0],p[2]-c.circle[2]);
  const a = angle(c.cuts[0]!.inner), b = angle(c.cuts.at(-1)!.inner) - a;
  const turn = Math.atan2(Math.sin(b),Math.cos(b));
  const r = c.radius + Math.min(3.30,c.laneWidth-.22);
  const run = Math.abs(turn)*r;
  const point = (s: number, x: number): Point => {
    const t = a + s*turn/run;
    return [c.circle[0]+Math.sin(t)*(r+x),c.circle[1]+.010,c.circle[2]+Math.cos(t)*(r+x)];
  };
  for(let s=.85;s+2.35<run;s+=2.05) {
    const dash = [point(s,-stripe/2),point(s+1.10,-stripe/2),
      point(s+1.10,stripe/2),point(s,stripe/2)] as const;
    const [l,m,n,o] = dash;
    if(area(l,m,n)>0) skin.quad(id+".slip.guide", "paint", l,m,n,o);
    else skin.quad(id+".slip.guide", "paint", o,n,m,l);
  }
}

/** Structural curb wall and solid walking-height cap. The asphalt below is
 * cut out of the apron, so no overlapping tyre contact reports a flat lane. */
export function addSlipIsland(skin: RouteSkin, id: string, corner: SlipCorner, curbHeight: number) {
  if (curbHeight <= 0) throw new RangeError("A channelized turn needs raised island stock");
  const cap = corner.island.map(p => shift(p, up, curbHeight));
  const top = cap[0]!;
  for (let i = 2; i < cap.length; i++) skin.tri(id + ".slip.island.cap", "walk", top, cap[i-1]!, cap[i]!, true);
  for (const [i, p] of corner.island.entries()) {
    const j = (i + 1) % cap.length;
    skin.quad(id + ".slip.island.kerb", "kerb", corner.island[j]!, p, cap[i]!, cap[j]!, true);
  }
}
