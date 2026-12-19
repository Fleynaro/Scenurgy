import type { Asset, PageInput, ResolveRequest, Surface, XZ } from "../contracts";
import { boundsOf, dice, owner, pointInPolygon } from "../core";
import { touches } from "../core/spatial";
import { serviceAsphaltAt } from "./court-drive";
import { estateAisle, estateCourtDepth, estateCourtWidths, estateParkingLayout,
  estateParkingRise, estateParkingStockFits } from "./estate-parking-paving";
import type { Parcel } from "./frontage";
import { corners, offset, relative } from "./metric";
import { fittedGround, footingCourses } from "./parcel-ground";
import type { Slot } from "./pockets";
import type { RearCourtRole } from "./rear-court-parking";

const disallowed=["service","industrial"] as const;
const feedHalf=2.8, radius=4.29, nose=3.258, tail=-1.227, halfCar=.98, axle=2.424, tyre=.68742;

/** @returns Positive overlap only. Exact paved edges and matching
 * corners can meet, but rotated eaves cannot open nominal slots. */
function overlaps(a:readonly XZ[],b:readonly XZ[]) {
  return [a,b].every(q=>[0,1].every(i=>{
    const o=q[i]!,p=q[i+1]!;
    const axis=(w:XZ)=>(p.z-o.z)*(w.x-o.x)-(p.x-o.x)*(w.z-o.z);
    const x=a.map(axis),z=b.map(axis);
    return Math.max(...x)>Math.min(...z)+1e-5&&Math.max(...z)>Math.min(...x)+1e-5;
  }));
}

/** @param lot - Original frontage, before its wing was cut back for service.
 * @param input - Signed land and occupancy constraints for the retained district.
 * @param terrain - Real dry grade, never an editor-plane proxy.
 * @param slots - The already owned parent programme.
 * @param role - Verified legacy housing, footing and street receiver.
 * @param request - Native fitting request for the household's independently
 * used footway. @param building - Actual canonical Mid masonry stock.
 * @returns A five/six bay forecourt alongside the native lane, or no lease.
 * A wide estate uses two three-car banks with a full-width turning head.
 * A shorter enclosure leaves an unmarked asymmetric cheek. Ordinary compact
 * plots stay unchanged (or can still keep the separately validated single bay).
 */
export function estateParking(lot:Parcel,input:PageInput,terrain:Surface,slots:readonly Slot[],
  role:RearCourtRole,request:ResolveRequest,building:Asset) {
  const {house,footing,lane}=role,p=lane.options[0]?.params;
  if(building.providerId!=="russia.stalinka"||building.frontYaw||building.params.corner==="none"||
      (p?.side!==-1&&p?.side!==1)||typeof p.depth!=="number"||typeof p.apron!=="number"||
      lot.width<35||lot.depth<32||(lot.context.urbanDetail??1)<.70||input.signal?.aborted)return;
  const {side,depth,apron}=p;
  const chart=fittedGround(request,building), courses=chart.params&&footingCourses(chart.params);
  const walk=courses?.find(s=>s.id==="court-walk");
  if(!walk||!courses?.some(s=>s.id==="wing-base"))return;
  const page=owner(lane.at), grade=terrain.groundAt(lane.at);
  const parcel=corners(lot.at,lot.yaw,lot.width,lot.depth);
  const at=(u:number,z:number)=>offset(lane.at,lot.yaw,-side*u,z);
  const centreOf=(s:{x:number;z:number})=>offset(footing.at,lot.yaw,s.x,s.z);
  const walkEdge=relative(lane.at,lot.yaw,centreOf(walk)).z+walk.depth/2;
  const solid=[...courses.map(r=>corners(centreOf(r),lot.yaw,r.width,r.depth)),
    ...slots.filter(s=>s!==lane&&s!==house&&s!==footing).map(s=>corners(s.at,lot.yaw,s.width,s.depth))];
  const permit=(q:XZ)=>{
    const now=owner(q),c=input.contextAt(q);
    return now.x===page.x&&now.z===page.z&&pointInPolygon(q,parcel)&&c.region==="russia"&&
      (c.era===undefined||c.era==="modern")&&(c.urbanDetail??1)>=.70&&(c.density??lot.density)>=.61&&
      (c.industry??0)<.45&&c.landUse!=="service"&&c.landUse!=="industrial"&&terrain.waterAt(q)===undefined&&
      terrain.wetDistance(q)>=2&&Math.abs(terrain.groundAt(q)-grade)<=.021&&
      Math.abs(terrain.urbanLiftAt?.(q)??0)<1e-4&&Math.abs(terrain.urbanReliefAt?.(q)??0)<1e-4;
  };
  // Small stable preference for more separation by a narrow, unpaved strip.
  // Bounded from the ACTUAL household course, not a seeded waypoint.
  const first=dice(input.map.seed,lot.id+":parking-offset")<.5;
  const padding=first?[.16,.35,.08,.54]:[.35,.16,.54,.08];
  for(const width of estateCourtWidths)for(const margin of padding){
    const mid=walkEdge+margin+estateCourtDepth/2;
    if(mid-estateAisle/2 < -depth/2+6.4-1e-5 || mid+estateAisle/2 > depth/2-apron-.8)continue;
    const pivot=at(feedHalf+width/2,mid);
    const shape=corners(pivot,lot.yaw,width,estateCourtDepth), bound=boundsOf(shape);
    if(solid.some(s=>overlaps(s,shape))||input.reservations.some(r=>touches(r.bounds,bound))||
      input.protectedLand?.(shape)||input.landUseOverlap?.(shape,disallowed))continue;
    const nx=Math.ceil(width/.50),nz=Math.ceil(estateCourtDepth/.50);
    let good=true;
    for(let i=0;i<=nx&&good;i++)for(let j=0;j<=nz&&good;j++)
      good=permit(at(feedHalf+1e-4+(width-1e-4)*i/nx,mid+estateCourtDepth*(j/nz-.5)));
    if(!good)continue;
    const going=(u:number,z:number,a:number)=>{
      const pos=(h:number,f:number)=>({u:u+Math.sin(a)*f+Math.cos(a)*h,
        z:z+Math.cos(a)*f-Math.sin(a)*h});
      for(const h of [-halfCar,halfCar])for(const f of [tail,nose]){
        const q=pos(h,f);
        if(q.u>feedHalf&&(q.u>feedHalf+width-.08||Math.abs(q.z-mid)>estateAisle/2-.055))return false;
      }
      for(const h of [-tyre,tyre])for(const f of [0,axle]){
        const q=pos(h,f);
        if(q.u>=feedHalf) {
          if(q.u>feedHalf+width-.05||Math.abs(q.z-mid)>estateAisle/2-.035)return false;
        }else if(!(q.u>=0&&Math.abs(q.z-mid)<=estateAisle/2) &&
          !serviceAsphaltAt(-side*q.u,q.z,depth,apron,side))return false;
      }
      return true;
    };
    const turn=[-1.06,-.70,-.47].some(entry=>{
      for(let j=0;j<=36;j++){
        const t=j/36;
        if(!going(entry*t*t*(3-2*t),mid+radius+5.4*(1-t),Math.atan2(entry*6*t*(1-t)/5.4,-1)))return false;
      }
      for(let j=1;j<=72;j++){
        const a=Math.PI*j/144;
        if(!going(entry+radius*(1-Math.cos(a)),mid+radius*(1-Math.sin(a)),Math.PI-a))return false;
      }
      return going(feedHalf+width-4,mid,Math.PI/2);
    });
    if(!turn)continue;
    // Do not change the direction or station of the already signed public
    // cut. Only turf inside this exact later mouth is removed from the lane.
    const shortBank=width>=21?0:first?1:-1;
    const paving:Slot={id:lot.id+":estate-parking",at:pivot,width,depth:estateCourtDepth,y:grade,tightCrop:true,
      options:[{classId:"public-paving",params:{layout:estateParkingLayout,width,side,shortBank}}]};
    const drive:Slot={...lane,options:[{...lane.options[0]!,params:{...p,estateMouth:mid}}]};
    return {paving,drive};
  }
  return undefined;
}

/** Require both native halves before removing turf or any old route. */
export function estateParkingMatches(plan:{drive:Slot;paving:Slot},road:Asset,parking:Asset){
  return road.providerId==="base.public-paving"&&Math.abs(road.max.y-estateParkingRise)<.001&&
    road.params.estateMouth===plan.drive.options[0]?.params?.estateMouth&&
    road.meshes.some(m=>m.material==="service-lane"&&m.indices.length>0)&&estateParkingStockFits(plan.paving,parking);
}
