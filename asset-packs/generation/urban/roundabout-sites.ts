import { laneEnvelope } from "../core/era";
import { expand, touches } from "../core/spatial";
import type { Context, Surface, XZ } from "../contracts";
import type { Run, SurveyInput } from "./district";
import { station, turn, type Junction } from "./junction";
import { crosses, distance, offset, sweep } from "./metric";
import { allocate, streetRoundaboutRadius } from "./projection";
import type { RoadPiece, Sweep } from "./types";

// Public junctions, not highway stock. Keep the same 2.85 m throat after
// the native cut for a raised splitter, lowered zebra and sound socket.
const fourWay = { socket: 16.35, cut: 13.5, apron: 5.2 };
const compactTee = { socket: 15.2, cut: 12.35, apron: 4.5 };
const landRadius = 12.55;

function profile(n: Junction, seed: number) {
  const count = n.arms.length;
  if (count !== 3 && (count !== 4 || !sample(seed,n.p))) return;
  const ordered = [...n.arms].sort((a,b) => a.angle-b.angle);
  if (count === 4) {
    if (ordered.some((a,i) => {
      const gap = turn(a.angle,ordered[(i+1)%4]!.angle);
      return gap < Math.PI*.367 || gap > Math.PI*.653;
    })) return;
    return fourWay;
  }
  // Fit a real T: one long curve turns around the missing arm, with two
  // separate tangent returns at the side road. A near-Y, driveway or a
  // strong main/side hierarchy remains an ordinary priority junction.
  // Unlike the four-way selection no random gate is needed: this second
  // topology has narrowly matched approaches and must pass the same lease.
  const gaps = ordered.map((a,i) =>
    ((ordered[i+1]?.angle ?? ordered[0]!.angle+2*Math.PI)-a.angle) * 180/Math.PI);
  const wide = Math.max(...gaps), narrow = Math.min(...gaps);
  const widths = n.arms.map(arm => arm.run.width);
  if (wide < 154 || wide > 194 || narrow < 74 ||
      Math.min(...widths) < 9.5 || Math.max(...widths) > 11.5 ||
      Math.max(...widths)-Math.min(...widths) > 1.1) return;
  return compactTee;
}

const local = (c: Context | undefined) => c?.region === "russia" &&
  (c.era ?? "modern") === "modern" && (c.scifi ?? 0) <= .65 &&
  (c.urbanRelief ?? 0) === 0 && (c.urbanDetail ?? 1) >= .68 &&
  !c.wetness && !c.roadWear && !c.snow && !c.winter &&
  c.landUse !== "industrial" && c.landUse !== "service" &&
  c.walkLeftDemand === undefined && c.walkRightDemand === undefined;

/** Geometry selects eligible sites first. A stable, sparse hash of station
 * coordinates then avoids roundabouts at every qualifying street corner. */
function sample(seed: number, p: XZ) {
  let h = seed ^ Math.imul(Math.round(p.x*1000),0x7feb352d) ^
    Math.imul(Math.round(p.z*1000),0x846ca68b);
  h = Math.imul(h ^ (h>>>16),0x45d9f3b);
  return ((h ^ (h>>>16))>>>0) % 7 === 0;
}

/** Retain the actual centre/courses, but use a larger physical public lease
 * only at an independently fitting, clear station. All mouths (their two
 * lanes AND walks) remain the same width and reconnect at the new native
 * ends; no road runs through the annulus. Simulate the worst possible
 * competing cut on the far end, not just the order in this page's map. */
export function fitAnnularJunctions(
  nodes: Map<string, Junction>, edges: readonly Run[], input: SurveyInput,
  surface: Surface, reservedTraffic: (r: Run) => boolean, stock: readonly Sweep[],
  makeHub: (j: Junction) => RoadPiece,
) {
  for (const n of nodes.values()) {
    const c = input.contextAt?.(n.p);
    if (!local(c) || n.nativeSetback !== undefined || n.radius < 8.6 ||
        Math.abs(surface.urbanLiftAt?.(n.p) ?? 0) > .002) continue;
    const shape = profile(n,input.map.seed);
    if (!shape) continue;
    const { socket:socketRadius, cut:nativeCut, apron } = shape;
    if (n.radius >= socketRadius || surface.wetDistance(n.p) < socketRadius+6 ||
        (surface.seaDistance?.(n.p) ?? Infinity) < socketRadius+6) continue;
    const reserve = sweep(n.p,n.p,landRadius);
    const bounds=expand(reserve.bounds, .12);
    const square=[
      bounds.min,{x:bounds.max.x,z:bounds.min.z}, bounds.max,{x:bounds.min.x,z:bounds.max.z},
    ];
    if (input.protectedLand?.(square) ||
        input.reservations.some(p=>touches(p.bounds,bounds)) ||
        input.map.features.some(f=>f.kind==="point"&&distance(n.p,f.at)<socketRadius+4) ||
        stock.some(s=>crosses(s,reserve))) continue;
    const incident = new Set(n.arms.map(a=>a.run));
    if (edges.some(r=>!incident.has(r) && crosses(r,reserve))) continue;

    let permit = true;
    for (const {run,toward,angle} of n.arms) {
      const peer=nodes.get(station(toward));
      const width=allocate({from:0,to:1,width:run.width,...(run.walks&&{walks:run.walks})},c);
      if (!peer || run.hard || run.socket || run.use || run.transitOnly || run.overRiver ||
          reservedTraffic(run) || width.lanes!==2 || width.laneWidth<2.72 ||
          Math.min(width.walkLeft,width.walkRight)<1.4 ||
          distance(n.p,toward)-socketRadius-Math.max(peer.radius,fourWay.socket)<5.5){
        permit=false;break;
      }
      const mo=offset(n.p,angle,0,socketRadius);
      if (input.protectedLand?.(laneEnvelope(n.p,mo,run.radius,.32)) ||
          input.reservations.some(x=>touches(x.bounds,sweep(n.p,mo,run.radius+.2).bounds)) ||
          [-run.radius,0,run.radius].some(x=>{
            const p=offset(n.p,angle,x,socketRadius+1.8);
            return !local(input.contextAt?.(p)) || Math.abs(surface.urbanLiftAt?.(p)??0)>.002;
          })) {permit=false;break;}
    }
    if (!permit) continue;
    const candidate={...n,radius:socketRadius,nativeSetback:nativeCut,annularApron:apron};
    try {
      const test=makeHub(candidate);
      if (streetRoundaboutRadius(test.route,c??{}) !== apron) continue;
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      continue;
    }
    n.radius=socketRadius;
    n.nativeSetback=nativeCut;
    n.annularApron=apron;
  }
}
