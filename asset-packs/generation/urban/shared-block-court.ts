import type { PageInput, Surface, XZ } from "../contracts";
import { boundsOf, owner } from "../core/geometry";
import { touches } from "../core/spatial";
import { residentialGate, servicedBy } from "./court-access";
import { longCourtLead, longRunForBank } from "./estate-parking-paving";
import type { Parcel } from "./frontage";
import { estateBankSizes, type EstateBankSize } from "./long-estate-pockets";
import { address, corners, distance, offset, relative } from "./metric";
import type { streets } from "./network";
import { clearWalk } from "./pockets";

export interface SharedBlockCourt {
  readonly lot: Parcel;
  readonly homes: readonly [Parcel,Parcel];
  /** Geometry admits two symmetric banks. It cannot create a dwelling estimate. */
  readonly maxBank: EstateBankSize;
}
const landForbidden = ["industrial","service"] as const;
const same = (a:XZ,b:XZ) => a.x === b.x && a.z === b.z;
const inOwner = (a:XZ,b:XZ) => same(owner(a),owner(b));

/** Touching already built verandas do not overlap. Compare actual oriented
 * envelopes: skewed bounding boxes alone cannot refuse a narrow city site. */
function overlaps(a:readonly XZ[],b:readonly XZ[]) {
  return [a,b].every(q=>[0,1].every(i=>{
    const o=q[i]!,p=q[i+1]!;
    const axis=(x:XZ)=>(p.z-o.z)*(x.x-o.x)-(p.x-o.x)*(x.z-o.z);
    const u=a.map(axis),v=b.map(axis);
    return Math.max(...u)>Math.min(...v)+.002 && Math.max(...v)>Math.min(...u)+.002;
  }));
}

/** An ordinary developed frontage on a real local street. Existing named
 * programmes, land reservations, tiered gardens and joined walking courts
 * aren't available for re-parcelling. Inspect both banks independently. */
function ordinary(p:Parcel){
  return p.count>=2 && p.width>=20 && p.depth>=29 && p.kerbReach>=.399 && p.roadWidth>=8.8 && p.roadWidth<=11 &&
    !p.fitness && !p.industrialCorner && !p.green && !p.bench && !p.exposed && !p.village && !p.court &&
    !p.quayAccess && !p.promenade && !p.parkWalk && !p.courtLink && !p.estateGarden && !p.ribbon && !p.ribbonPocket &&
    !p.recreation && !p.isolatedWalk && !p.terraceCourt && !p.spaciousEstate && !p.returns.length &&
    p.context.region==="russia" && (p.context.era??"modern")==="modern" &&
    (p.context.urbanDetail??1)>=.74 && (p.context.density??p.density)>=.65 &&
    (p.context.centrality??p.centerScore)>=.20 && (p.context.centrality??p.centerScore)<.76 &&
    (p.context.industry??0)<.42 && (p.context.landUse===undefined ||
      p.context.landUse==="mixed" || p.context.landUse==="residential");
}

/** @param lots - The uncut half-block property survey, before resolving
 * any default house, grass, drop-off or garage. @returns Ranked, optional
 * shared leases. A caller still certifies every home, drive and play member
 * before reserving any of these; the ordinary plots remain the fallback. */
export function sharedBlockCourts(
  lots:readonly Parcel[], plan:Pick<ReturnType<typeof streets>,"pieces"|"heritage">,
  input:PageInput,surface:Surface,
): SharedBlockCourt[] {
  const sides = new Map<string,Parcel[]>();
  for(const p of lots) if(ordinary(p)) {
    const key=address("bank",p.corridor,p.block,Math.round(Math.sin(p.yaw)*1e5),Math.round(Math.cos(p.yaw)*1e5));
    const row=sides.get(key)??[];
    row.push(p);sides.set(key,row);
  }
  const estates:SharedBlockCourt[]=[];
  for(const [side,values] of sides) {
    const row=values.sort((a,b)=>a.station-b.station);
    for(let j=1;j<row.length;j++) {
      const a=row[j-1]!, b=row[j]!;
      if(b.station!==a.station+1 || !inOwner(a.at,b.at) || Math.abs(a.verge-b.verge)>.001 ||
         a.roadWidth!==b.roadWidth || a.kerbReach!==b.kerbReach)continue;
      const apron=a.verge+a.kerbReach, depth=Math.min(a.depth,b.depth);
      const banks=estateBankSizes.find(n=>depth-longCourtLead-clearWalk-.29>=longRunForBank(n)+.03);
      if(!banks)continue;
      const fa=offset(a.at,a.yaw,0,a.depth/2+apron), fb=offset(b.at,b.yaw,0,b.depth/2+apron);
      const bank=relative(fa,a.yaw,fb), seam=Math.abs(bank.x)-(a.width+b.width)/2;
      if(Math.abs(bank.z)>.016 || seam<-.01 || seam>2.2)continue;
      const [l,r]=bank.x>0?[-a.width/2,bank.x+b.width/2]:[bank.x-b.width/2,a.width/2];
      const width=r-l-1.1;
      if(width<43||width>74)continue;
      const centre=(l+r)/2;
      // A new cut may move by only one small throat width. The block
      // proportions and both bordering addresses remain tied to their bank.
      for(const shift of [0,-2.6,2.6,-4.3,4.3]){
        const w=width-2*Math.abs(shift);
        if(w<43)continue;
        const mouth=offset(fa,a.yaw,centre+shift,0), at=offset(mouth,a.yaw,0,-depth/2-apron);
        const pivot=offset(at,a.yaw,0,apron/2), outline=corners(pivot,a.yaw,w,depth+apron),
          extent=boundsOf(outline), ground=surface.groundAt(at), mouthLoop=corners(mouth,a.yaw,7,2.4);
        if(!inOwner(a.at,at)||outline.some(q=>!inOwner(at,q)) ||
          input.protectedLand?.(outline)||input.landUseOverlap?.(outline,landForbidden)||
          input.reservations.some(r=>touches(r.bounds,extent)) ||
          lots.some(p=>p!==a&&p!==b&&touches(p.bounds,extent) &&
            overlaps(outline,corners(offset(p.at,p.yaw,0,(p.verge+p.kerbReach)/2),p.yaw,p.pavingWidth,p.depth+p.verge+p.kerbReach))))continue;
        if([at,...outline,...mouthLoop].some(q=>{
          const c=input.contextAt(q);
          return c.region!=="russia"||(c.era??"modern")!=="modern" ||
            (c.landUse!==undefined&&c.landUse!=="mixed"&&c.landUse!=="residential")||
            (c.density??a.density)<.65||(c.urbanDetail??1)<.74||(c.industry??0)>=.42||
            surface.wetDistance(q)<3 || Math.abs(surface.groundAt(q)-ground)>.021 ||
            (surface.urbanReliefAt?.(q)??0)>0;
        }))continue;
        const centreline=offset(mouth,a.yaw,0,a.roadWidth/2);
        const road=servicedBy(plan.pieces,plan.heritage,centreline,a.yaw,a.roadWidth);
        if(!road||!inOwner(at,road.at)||road.route.turnHeads?.length)continue;
        const merged:Parcel={...a,id:address("shared-court",side,a.station,b.station),at,width:w,depth,
          pavingWidth:w,bounds:extent,driveFront:road,panelPairFront:road,
          centerScore:Math.min(a.centerScore,b.centerScore),density:Math.min(a.density,b.density)};
        if(!residentialGate(merged,input,at,offset(mouth,a.yaw,0,-8),mouth,
          distance(mouth,fa)<distance(mouth,fb)?-1:1))continue;
        estates.push({lot:merged,homes:[a,b],maxBank:banks});
      }
    }
  }
  return estates.sort((a,b)=>b.maxBank-a.maxBank || b.lot.depth-a.lot.depth || b.lot.width-a.lot.width ||
    (a.lot.id<b.lot.id?-1:a.lot.id>b.lot.id?1:0));
}
