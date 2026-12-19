import type { Asset, PageInput, ResolveRequest, Surface, XZ } from "../contracts";
import { boundsOf, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { residentialGate } from "./court-access";
import { serviceAsphaltAt } from "./court-drive";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import { fittedGround, footingCourses } from "./parcel-ground";
import type { Slot } from "./pockets";
import {
  rearCourtBand, rearCourtEnd, rearCourtHalfDrive, rearCourtLayout, rearCourtLength,
  rearCourtRise, rearCourtWidths,
} from "./rear-court-paving";

const forbidden = ["service","industrial"] as const;
const curve = 4.29;
const axle = 2.424, tyre = .68742, width = .98, nose = 3.258, tail = -1.227;

export interface RearCourtRole {
  readonly house: Slot;
  readonly footing: Slot;
  readonly lane: Slot;
}

/** This layout is attached to one installed, full-depth masonry courtyard.
 * An ordinary square, private drive, public crossing or short panel court
 * is not a second candidate for these same square metres. */
export function rearCourtRole(lot:Parcel,input:PageInput,slots:readonly Slot[]):RearCourtRole|undefined {
  const c=lot.context;
  if(c.region!=="russia" || (c.era!==undefined&&c.era!=="modern") ||
    (c.landUse&&c.landUse!=="residential"&&c.landUse!=="mixed") ||
    (c.density??lot.density)<.61 || (c.urbanDetail??1)<.70 ||
    lot.green||lot.exposed||lot.parkWalk||lot.court||lot.ribbon||lot.village||lot.bench||lot.recreation||
    input.signal?.aborted) return;
  const house=slots.find(s=>s.id===lot.id);
  const footing=slots.find(s=>s.id===lot.id+":footing");
  const lane=slots.find(s=>s.id===lot.id+":service-drive");
  if(house?.options[0]?.providerId!=="russia.stalinka" || !lane?.gate || !footing) return;
  const p=lane.options[0]?.params;
  if(p?.layout!=="service-drive" || p.shortCourt || p.rearCourt || p.width!==5.6 || p.rise!==rearCourtRise ||
    typeof p.depth!=="number" || typeof p.apron!=="number" || (p.side!==1&&p.side!==-1)) return;
  const gate=residentialGate(lot,input,house.at,lane.at,offset(lane.at,lot.yaw,0,p.depth/2),p.side);
  if(!gate || gate.road!==lane.gate.road || gate.cut.side!==lane.gate.cut.side ||
    Math.abs(gate.cut.station-lane.gate.cut.station)>1e-5) return;
  return {house,footing,lane};
}

function overlaps(a:readonly XZ[],b:readonly XZ[]) {
  return [a,b].every(q=>[0,1].every(i=>{
    const f=q[i]!, t=q[i+1]!;
    const signed=(p:XZ)=>p.x*(t.z-f.z)+p.z*(f.x-t.x);
    const x=a.map(signed), y=b.map(signed);
    return Math.min(...x)<Math.max(...y)-1e-5&&Math.min(...y)<Math.max(...x)-1e-5;
  }));
}

/** @returns Centimetre-scale world footprint without claiming a second
 * page, another parcel, a tree/bench socket or a household walk. */
export function rearCourtParking(
  lot:Parcel,input:PageInput,terrain:Surface,slots:readonly Slot[],role:RearCourtRole,
  footingRequest:ResolveRequest,building:Asset,
) {
  const {house,footing,lane}=role;
  if(building.providerId!=="russia.stalinka" || building.frontYaw ||
    Number(building.params.wingBays)<2 || building.params.corner==="none") return;
  const saved=fittedGround(footingRequest,building);
  const walks=saved.params && footingCourses(saved.params);
  if(!walks?.some(s=>s.id==="court-walk") || !walks.some(s=>s.id==="wing-base")) return;
  const p=lane.options[0]!.params!, side=Number(p.side), depth=Number(p.depth), apron=Number(p.apron);
  const start=offset(lane.at,lot.yaw,0,-depth/2+3.2);
  const at=(x:number,z:number)=>offset(start,lot.yaw,-side*x,z);
  const ownerPage=owner(lane.at), grade=terrain.groundAt(lane.at);
  const paved=walks.map(r=>corners(offset(footing.at,lot.yaw,r.x,r.z),lot.yaw,r.width,r.depth));
  // Existing furnishings keep their reserved envelope even when the
  // chosen render tier happens not to draw their rails or foliage.
  const occupied=slots.filter(s=>s!==lane&&s!==house&&s!==footing)
    .map(s=>corners(s.at,lot.yaw,s.width,s.depth));
  const footprint=corners(lot.at,lot.yaw,lot.width,lot.depth);
  const fits=(p:XZ)=>{
    const o=owner(p), c=input.contextAt(p);
    return o.x===ownerPage.x&&o.z===ownerPage.z&&pointInPolygon(p,footprint)&&
      c.region==="russia" && (c.era===undefined||c.era==="modern") &&
      (c.urbanDetail??1)>=.70 && (c.density??lot.density)>=.61 &&
      (c.industry??0)<.45 && c.landUse!=="service" && c.landUse!=="industrial" &&
      terrain.waterAt(p)===undefined&&terrain.wetDistance(p)>=2&&
      Math.abs(terrain.groundAt(p)-grade)<=.021&&
      Math.abs(terrain.urbanLiftAt?.(p)??0)<1e-4&&Math.abs(terrain.urbanReliefAt?.(p)??0)<1e-4;
  };
  const throat=rearCourtBand.axis;
  for(const span of rearCourtWidths){
    const c=at(rearCourtHalfDrive+span/2,(rearCourtBand.low+rearCourtBand.high)/2);
    const shape=corners(c,lot.yaw,span,rearCourtLength);
    const bounds=boundsOf(shape);
    if(paved.some(r=>overlaps(r,shape))||occupied.some(r=>overlaps(r,shape))||
      input.reservations.some(r=>touches(r.bounds,bounds))||
      input.protectedLand?.(shape)||input.landUseOverlap?.(shape,forbidden)) continue;
    // The branch begins on a real adjoining boundary. Inset that one edge
    // only for numerical point-in-polygon ownership, not for physical fit.
    let available=true;
    const nx=Math.ceil(span/.48),nz=Math.ceil(rearCourtLength/.48);
    for(let i=0;i<=nx&&available;i++) for(let j=0;j<=nz&&available;j++)
      available=fits(at(rearCourtHalfDrive+1e-4+(span-1e-4)*i/nx,
        rearCourtBand.low+rearCourtLength*j/nz));
    if(!available)continue;
    const target=rearCourtEnd(span)-nose-.21;
    for(const entry of [-1.06,-.70]){
      const passes=(x:number,z:number,a:number)=>{
        for(const lx of [-width,width])for(const lz of [tail,nose]){
          const tx=x+Math.sin(a)*lz+Math.cos(a)*lx, tz=z+Math.cos(a)*lz-Math.sin(a)*lx;
          if(tx>rearCourtHalfDrive&&!(tx<rearCourtHalfDrive+span-.06&&
            tz>=rearCourtBand.low+.03&&tz<=rearCourtBand.high-.03))return false;
        }
        for(const f of [0,axle])for(const h of [-tyre,tyre]){
          const tx=x+Math.sin(a)*f+Math.cos(a)*h, tz=z+Math.cos(a)*f-Math.sin(a)*h;
          const slot=tz>=rearCourtBand.low+.04&&tz<=rearCourtBand.high-.04;
          if(tx>=rearCourtHalfDrive-.03 ? !slot||tx>=rearCourtHalfDrive+span-.06 :
            !(slot&&tx>=0 || serviceAsphaltAt(-side*tx,tz-depth/2+3.2,depth,apron,side)))return false;
        }
        return true;
      };
      let turn=true;
      for(let j=0;j<=36&&turn;j++){
        const s=j/36;
        turn=passes(entry*s*s*(3-2*s),throat+curve+5.4*(1-s),Math.atan2(entry*6*s*(1-s)/5.4,-1));
      }
      for(let j=1;j<=72&&turn;j++){
        const a=Math.PI/2*j/72;
        turn=passes(entry+curve*(1-Math.cos(a)),throat+curve*(1-Math.sin(a)),Math.PI-a);
      }
      for(let x=entry+curve;x<=target+.001&&turn;x+=.11)turn=passes(x,throat,Math.PI/2);
      if(!turn||!passes(target,throat,Math.PI/2))continue;
      const paving:Slot={id:lot.id+":rear-parking",at:c,width:span,depth:rearCourtLength,y:grade,tightCrop:true,
        options:[{classId:"public-paving",params:{layout:rearCourtLayout,width:span,side}}]};
      const drive:Slot={...lane,options:[{...lane.options[0]!,params:{...p,rearCourt:true}}]};
      return {paving,drive};
    }
  }
  return undefined;
}

export function rearCourtMatches(plan:{paving:Slot;drive:Slot},lane:Asset,bay:Asset) {
  return lane.providerId==="base.public-paving"&&lane.params.rearCourt===true&&
    lane.meshes.some(m=>m.part==="service-lane"&&m.indices.length>0)&&
    bay.providerId==="base.public-paving"&&bay.params.layout===rearCourtLayout&&
    bay.meshes.some(m=>m.part==="court-deck"&&m.indices.length===6)&&
    Math.abs(bay.max.x-bay.min.x-plan.paving.width)<.0001&&
    Math.abs(bay.max.z-bay.min.z-plan.paving.depth)<.0001&&
    Math.abs(bay.max.y-rearCourtRise)<.004;
}
