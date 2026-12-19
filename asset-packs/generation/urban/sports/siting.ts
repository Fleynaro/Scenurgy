import type { Context, XZ } from "../../contracts";
import type { Obligation, Prepared } from "../../core/prepare";
import { boundsOf, dice, pointInPolygon } from "../../core/geometry";
import { compareId, expand, featureBounds, featureWidth, touches } from "../../core/spatial";
import { corners, distance, heading, interpolate, occupies, offset, relative, sweep, within } from "../metric";
import { courtProviderId, courtSettings, gateWidth } from "./stock";
import { russianVenue } from "../venue-access";

const normalDepth = 5.4;
const valid = (c: Context) => russianVenue(c) && (c.industry ?? 0)<.35 &&
  (c.cultivation ?? 0)<.16 && c.urbanDetail!==0 &&
  c.landUse!=="industrial" && c.landUse!=="service" && c.landUse!=="residential";
const completeIn = (land:readonly XZ[],p:readonly XZ[]) =>
  p.every((a,i)=>pointInPolygon(a,land)&&within(land,a,p[(i+1)%p.length]!,.005));

/** @param world - Original drawn land and stock controls, before local infill.
 * @param demand - Explicit Area.required entry. No inference from a hall,
 * a park, generated density, an existing house or the fixture name.
 * @returns A short bounded surveyed gate offer, not permission to build:
 * the required-placement prepass still needs the owning native sidewalk and
 * dry mesh bearing, and the proposal may not replace another reservation. */
export function surveyCourtRoad(world: Prepared, demand: Obligation): Obligation | undefined {
  const area=demand.area;
  if(world.map.mode!=="exterior"||!area||
     (area.role!=="district"&&area.role!=="context")||
     demand.need.providerId!==undefined&&demand.need.providerId!==courtProviderId)return;
  const p=courtSettings(demand.need.params);
  if(!p)return;
  const bounds=boundsOf(area.points);
  const centre={x:(bounds.max.x+bounds.min.x)/2,z:(bounds.max.z+bounds.min.z)/2};
  const limit=expand(bounds,24);
  const strokes=world.map.features.filter(f=>f.kind==="line"&&
    (f.role==="road"||f.role==="river"||f.role==="tram")&&touches(featureBounds(f),limit))
    .sort(compareId);
  // A park, ravine or protected quiet ground remains that programme even
  // if a second overlapping board area appears to offer a dry bearing.
  const reserved=world.map.features.filter(f=>f.kind==="area"&&
    (f.role==="forest"||f.role==="field"||f.role==="lake"||f.role==="sea"||f.role==="cave")&&
    touches(featureBounds(f),limit));
  const roadOffer:{point:XZ;approach:NonNullable<Obligation["approach"]>;fit:number;key:string}[]=[];
  for(const road of strokes.slice(0,40)){
    if(road.kind!=="line"||road.role!=="road"||Math.abs(road.height??0)>0.001)continue;
    const width=featureWidth(road);
    if(width<8.8||width>16)continue;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1]!,b=road.points[i]!, length=distance(a,b);
      const safety=(p.width/2+7)/length;
      if(safety>=.5 || !touches(expand(boundsOf([a,b]),24),limit))continue;
      const target=relative(a,heading(a,b),centre).z/length;
      const aligned=Math.max(safety,Math.min(1-safety,target));
      for(const shift of [0,-3.4,3.4]){
        const t=aligned+shift/length;
        if(t<safety||t>1-safety)continue;
        const kerb=interpolate(a,b,t);
        for(const side of [-1,1]){
          const yaw=heading(a,b)+side*Math.PI/2;
          const authored=demand.need.yaw;
          if(authored!==undefined&&Math.abs(Math.atan2(Math.sin(yaw-authored),Math.cos(yaw-authored)))>.015)continue;
          const point=offset(kerb,yaw,0,-width/2-normalDepth-p.depth/2);
          const mouth=offset(kerb,yaw,0,-width/2-normalDepth/2);
          const footprint=corners(point,yaw,p.width,p.depth);
          const ingress=corners(mouth,yaw,gateWidth,normalDepth+.18);
          if(!completeIn(area.points,footprint)||!completeIn(area.points,ingress)||
             ![point,mouth,...footprint,...ingress].every(q=>valid(world.contextAt(q)))||
             world.protectedLand?.(footprint)||world.protectedLand?.(ingress)||
             world.landUseOverlap?.(footprint,["residential","service","industrial"])||
             world.landUseOverlap?.(ingress,["residential","service","industrial"]))continue;
          if(reserved.some(f=>f.kind==="area"&&
            [footprint,ingress].some(loop=>loop.some(q=>pointInPolygon(q,f.points))||
             f.points.some((q,j)=>occupies(loop,sweep(q,f.points[(j+1)%f.points.length]!,.008))))))continue;
          if(strokes.some(f=>f.kind==="line"&&f.points.some((start,j)=>{
            const end=f.points[j+1];
            return !!end&&!(f.id===road.id&&i===j+1)&&[footprint,ingress].some(loop=>
              occupies(loop,sweep(start,end,featureWidth(f)/2+.02)));
          })))continue;
          const source=JSON.stringify([demand.id,road.id,i,side,Math.round(t*length*10)]);
          roadOffer.push({point,approach:{at:mouth,width:gateWidth,depth:normalDepth,yaw,sports:true,
            stadiumStreet:{id:road.id,width}},fit:distance(point,centre)+.2*dice(world.map.seed,source),key:source});
        }
      }
    }
  }
  const offer=roadOffer.sort((a,b)=>a.fit-b.fit||compareId({id:a.key},{id:b.key}))[0];
  return offer&&{...demand,points:[offer.point],streetPriority:"before-local-layout",approach:offer.approach,
    need:{...demand.need,providerId:courtProviderId,yaw:offer.approach.yaw}};
}
