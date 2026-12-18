import type { Context, Surface, XZ } from "../contracts";
import { dice } from "../core";
import { laneEnvelope } from "../core/era";
import { touches } from "../core/spatial";
import type { Run, SurveyInput } from "./district";
import { station, turn, type Junction } from "./junction";
import { corners, crosses, distance, offset, sweep } from "./metric";
import { allocate, streetChannelizedWidth } from "./projection";
import { regionalAsphalt } from "./street-finish";
import type { RoadPiece, Sweep } from "./types";

const deg = Math.PI / 180;
const ends = [23.65, 26.10] as const;
const throat = 2.85;

/** Restrict this optional street type to modern, dry, moderately dense
 * arterial neighbourhoods. A rail connection, explicit walk width or grade
 * request is not permission to move a curb. */
function eligible(c: Context | undefined): c is Context {
  return !!c && regionalAsphalt(c) && (c.density ?? .6) >= .5 &&
    (c.urbanDetail ?? 1) >= .72 && (c.urbanRelief ?? 0) === 0 &&
    !c.roadWear && !c.wetness && !c.snow && !c.winter &&
    c.landUse !== "service" && c.landUse !== "industrial" &&
    c.walkLeftDemand === undefined && c.walkRightDemand === undefined;
}

/** Add a minor-to-major slip to selected T-junctions and crossroads. A wide avenue must
 * already exist; do not generate or widen one to force a variant. Signed
 * bounds cover even the fan outside radial sweeps, so an explicit point or
 * parcel vetoes the offer before any neighbouring pavement is shortened.
 * The two mouth options leave the same native zebra and pedestrian join. */
export function fitChannelizedJunctions(
  nodes: ReadonlyMap<string, Junction>, edges: readonly Run[], input: SurveyInput,
  surface: Surface, hasRail: (run: Run) => boolean, stock: readonly Sweep[],
  hub: (n: Junction) => RoadPiece,
) {
  const contextAt = input.contextAt;
  if (!contextAt) return;
  const explicit = input.map.features.flatMap(f => f.kind === "point" ? [f.at] : []);
  type Offer = { node: Junction; radius: number; nativeSetback: number; slip: NonNullable<Junction["rightTurn"]>; };
  const offers: Offer[] = [];
  for (const n of nodes.values()) {
    const c = contextAt(n.p);
    if (!eligible(c) || (n.arms.length !== 3 && n.arms.length !== 4) || n.nativeSetback !== undefined ||
        n.radius >= ends[1]) continue;
    const sections = n.arms.map(({run}) => allocate({
      from: 0, to: 1, width: run.width, ...(run.walks && {walks: run.walks}),
    }, c));
    if (sections.some(s => s.laneWidth < 2.58 || Math.min(s.walkLeft, s.walkRight) < 1.4) ||
        n.arms.some(({run}) => run.hard || run.socket || run.use || run.overRiver ||
          run.transitOnly || hasRail(run))) continue;
    const main = n.arms.filter((_,i)=>sections[i]!.lanes >= 4);
    if (main.length !== 2 || sections.some(s=>s.lanes!==2 && s.lanes<4) ||
        Math.abs(main[0]!.run.width-main[1]!.run.width) > .25 ||
        turn(main[0]!.angle,main[1]!.angle) < 166*deg) continue;
    const ordered = n.arms.map((a,i)=>({i,angle:a.angle})).sort((a,b)=>a.angle-b.angle);
    const pairs = ordered.flatMap(({i: inbound, angle}, k)=>{
      const {i: outbound, angle: to} = ordered[(k + ordered.length - 1) % ordered.length]!;
      const angleBetween = turn(angle,to);
      return sections[inbound]!.lanes===2 && sections[outbound]!.lanes>=4 &&
        angleBetween >= 75*deg && angleBetween <= 105*deg
        ? [{inbound,outbound,key:station(n.arms[inbound]!.toward)}] : [];
    }).sort((a,b)=>a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    if (!pairs.length) continue;
    // Site and side selection are stable even if a neighbour window orders
    // the same roads in the opposite sequence. Do not prescribe one layout.
    if (pairs.length>1 && dice(input.map.seed,"channelized-bank:"+station(n.p))>.5) pairs.reverse();
    const widest = Math.max(...n.arms.map(a=>a.run.radius));
    const incident = new Set(n.arms.map(a=>a.run));
    for (const r of ends) {
      if (r <= n.radius) continue;
      const lease = Math.hypot(r, widest) + .18;
      const reserve = sweep(n.p, n.p, lease);
      if (surface.wetDistance(n.p) <= lease + 4 || (surface.seaDistance?.(n.p) ?? Infinity) <= lease + 4 ||
          Math.abs(surface.urbanLiftAt?.(n.p) ?? 0) > .002 ||
          input.protectedLand?.(corners(n.p, 0, 2 * lease, 2 * lease)) ||
          input.reservations.some(x=>touches(x.bounds,reserve.bounds)) ||
          explicit.some(p=>distance(n.p,p) < lease+3) ||
          stock.some(x=>crosses(x,reserve)) ||
          edges.some(x=>!incident.has(x) && crosses(x,reserve))) continue;
      // Use the largest possible other cut even if that site is owned by a
      // different page. Reject sufficiently short former lot/drive frontages.
      if (n.arms.some(({run,toward,angle}) => {
        const peer = nodes.get(station(toward));
        if (!peer || distance(n.p,toward)-r-Math.max(peer.radius,ends[1])<6) return true;
        const end = offset(n.p,angle,0,r);
        return input.protectedLand?.(laneEnvelope(n.p,end,run.radius,.35)) ||
          [-run.radius,0,run.radius].some(x=>{
            const p=offset(n.p,angle,x,r+1);
            return !eligible(contextAt(p)) || surface.wetDistance(p) < 9 ||
              Math.abs(surface.urbanLiftAt?.(p) ?? 0) > .002;
          });
      })) continue;
      let offer: Offer | undefined;
      for (const {inbound,outbound} of pairs) {
        const slip = { edges: [inbound,outbound] as const, width: 0, lease };
        const candidate = { ...n, radius:r, nativeSetback:r-throat, rightTurn:slip };
        let width: number | undefined;
        try {
          width = streetChannelizedWidth(hub(candidate).route,c);
        } catch (error) {
          if (!(error instanceof RangeError)) throw error;
        }
        if (width) {
          offer = {node:n,radius:r,nativeSetback:r-throat,slip:{...slip,width}};
          break;
        }
      }
      if (!offer) continue;
      offers.push(offer);
      break;
    }
  }
  for(const {node,radius,nativeSetback,slip} of offers) {
    node.radius=radius;
    node.nativeSetback=nativeSetback;
    node.rightTurn=slip;
  }
}
