import type { Bounds, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, inBounds, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { industrialCourt } from "./industrial-court";
import { address, corners, cut, distance, interpolate, offset } from "./metric";
import type { Slot } from "./pockets";

type Axis = "s" | "n" | "w" | "e";
export type WorkyardBank = readonly [Axis, number, XZ, XZ, XZ, XZ];
export type CornerWorkyard = {
  readonly lot: Parcel;
  readonly shell: readonly XZ[];
  readonly buffer: readonly XZ[];
};
export type WorkyardCorner = { readonly id: string; readonly trials: readonly CornerWorkyard[] };
type Fits = (quad: readonly [XZ, XZ, XZ, XZ], ring: readonly XZ[], bounds: Bounds, roadWidth?: number) => boolean;

const use = ["industrial"] as const;
// A full van pad and modest service hall, not a warehouse queue on a public street.
const covers = [[26, 30], [24, 29], [30, 31], [34, 32]] as const;
const stations = [.5, .375, .625, .4375, .5625, .3125, .6875, .46875, .53125];
const verge = 4.1, flush = .4, approach = verge + flush;

function intersects(a: readonly XZ[], b: readonly XZ[]) {
  return a.some(p => pointInPolygon(p, b)) || b.some(p => pointInPolygon(p, a)) ||
    a.some((p,i) => b.some((q,j) => !!cut(a.at(i-1)!,p,b.at(j-1)!,q)));
}
const modern = (p: ReturnType<PageInput["contextAt"]>) => p.region === "russia" &&
  (p.era === undefined || p.era === "modern") && p.density !== 0 &&
  p.urbanDetail !== 0 && p.industry !== 0;

/** The two perpendicular ways already exist. Survey both opportunities in
 * their original block before proposing a single additional lease. */
export function surveyWorkyardCorner(
  source: string, i: number, j: number, banks: readonly WorkyardBank[],
  input: PageInput, surface: Surface, fits: Fits,
): WorkyardCorner | undefined {
  const first = banks[0];
  if (!input.landUseCovers || !first) return;
  // One authority per physical block. No neighbouring worker can elect a
  // different bank at its own crop edge or install a second copy.
  const center=interpolate(interpolate(first[2],first[4],.5),interpolate(first[3],first[5],.5),.5);
  const home=owner(center);
  if (home.x!==input.page.x || home.z!==input.page.z) return;
  const trials: CornerWorkyard[] = [];
  for (const [axis, w, u, v, r, s] of banks) {
    if (w < 8.8 || w > 11) continue;
    const quad = [u,v,r,s] as const, len = distance(u,v);
    const yaw = Math.atan2(v.z-u.z,u.x-v.x);
    for (const t of stations) {
      const mouth = offset(interpolate(u,v,t),yaw,0,-w/2);
      if (input.contextAt(mouth).landUse !== "industrial" || !modern(input.contextAt(mouth))) continue;
      for (const [width,depth] of covers) {
        if (len * Math.min(t,1-t) < width/2+4) continue;
        const at = offset(mouth,yaw,0,-approach-depth/2), context = input.contextAt(at);
        if (!modern(context)) continue;
        const shell = corners(offset(at,yaw,0,approach/2),yaw,width,depth+approach);
        // Keep the very same rear and side protection as ordinary industrial courts.
        const buffer = corners(offset(at,yaw,0,-2.5),yaw,width+10,depth+5);
        const bounds = boundsOf(shell), safeguard = boundsOf(buffer);
        // This recovery adds no split apron or rotating owner. The guard may
        // cross a chunk seam as it is read only, not rendered geometry.
        if (!shell.every(p=>inBounds(input.bounds,p)) ||
            !input.landUseCovers(shell,use) || !input.landUseCovers(buffer,use) ||
            input.protectedLand?.(shell) || input.protectedLand?.(buffer) ||
            [...shell,...buffer].some(p => !modern(input.contextAt(p))) ||
            !fits(quad,shell,bounds,w) || !fits(quad,buffer,safeguard)) continue;
        if (input.map.features.some(f => f.kind==="area" &&
            (f.context?.density === 0 || f.context?.urbanDetail === 0 ||
             f.context?.industry === 0 || f.role==="forest" || f.role==="lake" || f.role==="sea") &&
            (intersects(shell,f.points) || intersects(buffer,f.points)))) continue;
        const ownerWidth = axis === "n" || axis === "s";
        const lot: Parcel = {
          id: address(source,"corner-workyard",i,j,axis), source, context, at, yaw, width, depth,
          verge, roadWidth: w, pavingWidth: width, kerbReach: flush, bounds,
          station: 0, count: 1, corridor: ownerWidth
            ? address(source,"row","east",j+Number(axis==="n"))
            : address(source,"row","north",i+Number(axis==="e")),
          block: ownerWidth?i:j, returns: [], village: false, court: false, exposed: false,
          urbanity: surface.urbanityAt?.(at) ?? 1, centerScore: context.centrality ?? 0,
          density: context.density ?? 1, industrialCorner: true,
        };
        trials.push({ lot, shell, buffer });
      }
    }
  }
  return trials.length ? { id: address(source,"corner-workyard",i,j), trials } : undefined;
}

/** Baseline frontages and park programmes have first refusal. An empty
 * housing proposal vetoed by signed zoning is not treated as occupied; a
 * compatible existing launch, pedestrian route, garden or pin never moves. */
export function recoverCornerWorkyards(
  cornersToSurvey: readonly WorkyardCorner[], input: PageInput, survey: FuelSurvey,
  ordinary: readonly Parcel[], programme: (p: Parcel) => readonly Slot[],
) {
  const won: CornerWorkyard[] = [], used = new Set<string>();
  const known = new Map<string,readonly Slot[]>();
  const planned = (p: Parcel)=>{
    let slots=known.get(p.id);
    if(!slots){slots=programme(p);known.set(p.id,slots);}
    return slots;
  };
  for (const group of [...cornersToSurvey].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)) {
    for (const trial of group.trials) {
      const { lot, shell, buffer }=trial, bounds=boundsOf([...shell,...buffer]);
      const hits=(ring:readonly XZ[])=>intersects(shell,ring)||intersects(buffer,ring);
      if (won.some(n=>hits(n.shell)||hits(n.buffer))) continue;
      if (ordinary.some(p=>{
        if (p.parkWalk?.footprint.some(f=>touches(f,bounds)) ||
            (p.spaciousEstate && touches(p.spaciousEstate.bounds,bounds) && planned(p).length)) return true;
        if (!touches(p.bounds,bounds)) return false;
        if (p.fitness||p.green||p.bank||p.estateGarden||p.ribbonPocket||p.quayAccess) return true;
        const apron=p.verge+p.kerbReach;
        const footprint=corners(offset(p.at,p.yaw,0,apron/2),p.yaw,p.pavingWidth,p.depth+apron);
        const slots=planned(p);
        return (slots.length>0&&hits(footprint)) || slots.some(s=>
          hits(corners(s.at,p.yaw+(s.turn??0),s.width,s.depth)));
      })) continue;
      const lease=industrialCourt(lot,input,survey,"compact"), gate=lease?.find(s=>s.gate)?.gate;
      if (!gate) continue;
      const receive=gate.road+":"+gate.side;
      if (used.has(receive) || ordinary.some(p=>touches(p.bounds,bounds) &&
        planned(p).some(s=>s.gate?.road===gate.road && s.gate.side===gate.side &&
          Math.abs(s.gate.cut.station-gate.cut.station)<12))) continue;
      won.push(trial);
      used.add(receive);
      break;
    }
  }
  return won.map(n=>n.lot);
}
