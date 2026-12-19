import type { Asset, Context, PageInput, ResolveRequest, XZ } from "../contracts";
import { boundsOf, dice, owner } from "../core";
import { touches } from "../core/spatial";
import { servicedBy } from "./court-access";
import type { Parcel } from "./frontage";
import type { FuelSurvey } from "./fuel-access";
import { corners, offset, relative } from "./metric";
import type { Kind, Slot } from "./pockets";
import { allocate } from "./projection";

const tag=":workday-frontage:",edge=.23,tolerance=.0005;
type Plan={slots:readonly Slot[];stock:Map<string,Asset>};
type Request=(slot:Slot,choice:Kind,context:Context)=>ResolveRequest;

/** @param slot - Signed rectangular area in the lot frame.
 * @param asset - Native stock already resolved at this LOD.
 * @returns Whether the real unshifted geometry owns exactly this placement. */
function fits(slot:Slot,asset:Asset){
 const yaw=(slot.turn??0)-(asset.frontYaw??0),anchor=asset.anchor;
 const local=offset({x:0,z:0},yaw,-(anchor?.x??0),-(anchor?.z??0));
 return asset.meshes.some(m=>m.indices.length>0)&&
  [asset.min.x,asset.max.x].every(x=>[asset.min.z,asset.max.z].every(z=>{
   const p=offset(local,yaw,x,z);
   return Math.abs(p.x)<=slot.width/2+tolerance&&Math.abs(p.z)<=slot.depth/2+tolerance;
  }));
}

/** @param asset - Real native building triangles, including its door frame.
 * @param depth - Nominal body depth in metres (front has positive local Z).
 * @returns Whether the supplied body actually has a centre threshold at
 * private deck level; an anonymous display wall must not take this lease. */
function nativeDoor(asset:Asset,depth:number){
 return asset.meshes.some(m=>m.surfaces?.some(s=>{
  if(!s.part.includes(".entry.frame")||!s.indexCount)return false;
  for(let j=s.firstIndex;j<s.firstIndex+s.indexCount;j++){
   const n=3*Number(m.indices[j]);
   if(Math.abs(Number(m.positions[n]))<2&&Math.abs(Number(m.positions[n+1]))<.002&&
     Number(m.positions[n+2])>depth/2-.1)return true;
  }
  return false;
 }));
}

/** @param c - Effective authored district context at a proposed doorway.
 * @returns Whether industrial workers and residents may share this parcel's
 * pedestrian frontage; an explicit residential veto or zero wins. */
function modern(c:Context){
 return c.region==="russia"&&(c.era==="modern"||c.era===undefined)&&
  (c.density??1)>0&&(c.urbanDetail??1)>0&&!(c.urbanRelief??0)&&
  c.landUse!==undefined&&c.landUse!=="residential"&&c.industry!==0;
}

/** @param lot - Retained native street address, not a synthetic empty pixel.
 * @param input - Effective signed neighbourhood and spatial vetoes.
 * @param surveyed - Existing streets, ground, and independently surveyed lots.
 * @param prior - Old site proposal. An existing offer keeps first refusal.
 * @param request - Native resolver path for exactly this footprint and city.
 * @returns A supply shop with collection bay or a shift café with its own
 * seating bay, reached from a native public footway without changing it.
 * This is an optional whole compound, not a truck entrance, or a replacement
 * for a real house, civic destination, active workshop or park. */
export async function workdayFront(
 lot:Parcel,input:PageInput,surveyed:FuelSurvey,prior:readonly Slot[],request:Request,
):Promise<Plan|undefined>{
 const {at,yaw,id,width,depth,roadWidth,verge,kerbReach}=lot;
 const context=input.contextAt(at),covers=input.landUseCovers;
 const use=context.landUse;
 if(!covers||!use||!modern(context)||!kerbReach||
   width<22.65||depth<23.2||roadWidth<8.8||roadWidth>12.6||lot.urbanity<.55||
   lot.village||lot.exposed||lot.court||lot.bench||lot.ribbon||lot.bank||lot.green||
   lot.parkWalk||lot.promenade||lot.quayAccess||lot.estateGarden||lot.ribbonPocket||
   lot.industrialCorner||lot.terraceCourt||lot.recreation||lot.courtLink||lot.returns.length||
   prior.some(s=>!!s.gate))return;
 // Narrowly preserve alternative programmes, even when cropped or refused.
 // The only existing offer we may rescue is an ordinary unbuilt shop.
 const old=prior[0],candidate=old?.options[0];
 if(old&&(old.id!==id||candidate?.classId!=="commercial"||candidate.params?.purpose!=="shop"||
   prior.slice(1).some(s=>!["paving","light","bed","tree","seat","bin","billboard"].some(k=>s.id===id+":"+k))))return;
 const nearby=surveyed.lots?.some(other=>{
   if(other.id===id||other.court||other.green||!other.kerbReach||other.roadWidth<8.8)return false;
   const c=input.contextAt(other.at),dist=Math.hypot(other.at.x-at.x,other.at.z-at.z);
   return c.landUse==="industrial"&&(c.industry??.5)>.47&&dist>=22&&dist<=105;
 });
 if(!nearby||(use==="industrial"&&(context.industry??.5)<.47))return;

 const roadEnd=depth/2+verge+kerbReach;
 const q=offset(at,yaw,0,roadEnd);
 const road=servicedBy(surveyed.plan.pieces,surveyed.plan.heritage,
   offset(q,yaw,0,roadWidth/2),yaw,roadWidth,36);
 const link=road?.route.links[0];
 if(!road||!link)return;
 const place=relative(road.at,road.yaw,q),section=allocate(link,(input.streetContextAt??input.contextAt)(road.at));
 const a=road.route.nodes[link.from],b=road.route.nodes[link.to];
 const foot=place.x<0?section.walkLeft:section.walkRight;
 const ground=surveyed.surface.groundAt(at);
 if(!a||!b||foot<1.4||Math.abs(Math.abs(place.x)-roadWidth/2)>tolerance||
   Math.min(place.z-a.z,b.z-place.z)<3.6||
   Math.abs(road.at.y+.15-ground-edge)>tolerance)return;

 // Survey the whole short walking strip and the building bearing instead
 // of using the street centreline as a grade or circumventing a veto.
 const boundary=corners(offset(at,yaw,0,(verge+kerbReach)/2),yaw,width,depth+verge+kerbReach);
 const estate=boundsOf(boundary),base=surveyed.surface.bearing?.(boundary);
 if(!base||Math.max(Math.abs(base.min-ground),Math.abs(base.max-ground))>.003||
   !covers(boundary,[use])||input.protectedLand?.(boundary)||
   input.reservations.some(x=>x.id.startsWith("pin:")&&touches(x.bounds,estate))||
   [q,at,...boundary].some(x=>!modern(input.contextAt(x))||
     surveyed.surface.waterAt(x)!==undefined||surveyed.surface.wetDistance(x)<12||
     Math.abs(surveyed.surface.urbanLiftAt?.(x)??0)>.001))return;
 if(old){
  for(const option of old.options){
   const asked=request(old,option,context);
   // Do not interpret a missing Far skin as a vacant plot if the
   // independently pinned building actually fits at any displayed tier.
   for(const lod of [0,2] as const){
    const baseline=await input.resolve({...asked,lod});
    if(!baseline.issue&&fits(old,baseline.asset))return;
    if(baseline.issue&&!(["conflict","unsupported"].includes(baseline.issue.code)))return;
   }
  }
 }

 const pick=(n:string)=>dice(input.map.seed,id+":workday:"+n);
 const meal=pick("use")<.40+(roadWidth<10?.14:0);
 const w=Math.floor(Math.min(27,Math.max(22,width-1.20))*10)/10;
 const d=Math.floor(Math.min(22,Math.max(18,depth-6.25))*10)/10;
 const front= -depth/2 + .62+d;
 const name=id+tag+(meal?"shift-cafe":"supply-shop");
 const offer:Kind={classId:"commercial",providerId:"buildings.commercial",params:{
  purpose:"shop",width:w,depth:d,floors:1,storeyHeight:meal?3.95:4.3,wallThickness:.18,interior:false,
  composition:"linear",towers:1,podiumFloors:0,bridges:0,footprint:"rectangle",roof:"flat",
  driftX:0,driftZ:0,taper:0,twist:0,belly:0,
  setbacks:0,wave:0,cantilever:0,antenna:0,plant:0,
  fins:0,ledge:.035,overhang:.05,columns:0,bracing:0,ornament:.14,
  groundUse:meal?"hospitality":"retail",tenant:meal?(pick("menu")<.5?"diner":"cafe"):"market",
  cladding:meal?(pick("skin")<.5?"brick":"plaster"):"metal",
  windowStyle:meal?"punched":"ribbon",glazing:meal?.47:.63,storefront:meal?.62:.77,
  signage:.65,signScript:"cyrillic",canopy:meal?.35:.20,awnings:meal?.62:.22,
  doorWidth:meal?2.05:2.4,
 }};
 const hall:Slot={id:name,at:offset(at,yaw,0,front-d/2),width,depth:Math.min(depth,d+3.50),step:edge,
  options:[offer],horizonMass:true};
 const asked=request(hall,offer,input.contextAt(hall.at));
 let body:Asset|undefined,rear=Infinity,nose=-Infinity;
 // All tiers own the same structural seating rectangle. Geometry drops
 // render moulding, not centimetres of the next pedestrian approach.
 for(const lod of [0,1,2] as const){
  const built=await input.resolve({...asked,lod});
  if(built.issue||built.asset.providerId!==offer.providerId||!fits(hall,built.asset)||
    built.asset.frontYaw||built.asset.anchor?.x||built.asset.anchor?.y||built.asset.anchor?.z||
    !nativeDoor(built.asset,d))return;
  rear=Math.min(rear,built.asset.min.z);
  nose=Math.max(nose,built.asset.max.z);
  if(lod===input.lod)body=built.asset;
 }
 if(!body)return;
 const origin=relative(at,yaw,hall.at);
 const start=origin.z+rear-.08, apron=origin.z+nose+.07;
 const inner=roadEnd-1.55, reach=inner-apron;
 if(reach<2.65||start< -depth/2||apron>depth/2+1.3)return;

 const result:Slot[]=[hall],stock=new Map([[name,body]]);
 /** @param key - Stable floor role. @param x - Metres across frontage.
  * @param a - Rear course station. @param b - Forward course station.
  * @param w - Physical clear width; independent surfaces share exact seams. */
 const floor=(key:string,x:number,a:number,b:number,w:number)=>{
   const d=b-a;
   result.push({id:id+tag+key,at:offset(at,yaw,x,(a+b)/2),width:w,depth:d,tightCrop:true,
    options:[{classId:"public-paving",providerId:"base.public-paving",params:{width:w,depth:d,rise:edge,side:1,skew:0}}]});
 };
 floor("footing",0,start,apron,width);
 floor("arrival",0,apron,inner,3.1);
 floor("street-join",0,inner,roadEnd,width);
 const hand=pick("forecourt-hand")>.5?1:-1;
 const wing=Math.min(meal?5.75:4.6,width/2-2.22);
 const x=hand*(1.55+wing/2),z=(apron+inner)/2;
 floor("serving-bay",x,apron,inner,wing);
 const amenity:Kind=meal?{classId:"park-table",providerId:"streetscape.park-table",params:{}}:
   {classId:"cycle-rack",providerId:"streetscape.cycle-rack",params:{hoops:4,depth:.76,spacing:.69,tie:.41,reflective:false}};
 result.push({id:id+tag+(meal?"break-table":"collection-rack"),at:offset(at,yaw,x,z),
   width:wing-.25,depth:reach-.2,step:edge,tightCrop:true,options:[amenity]});

 const own=owner(at);
 if(result.some(t=>{const p=owner(t.at);return p.x!==own.x||p.z!==own.z;}))return;
 for(const slot of result.slice(1)){
  const opt=slot.options[0];if(!opt)return;
  const hit=await input.resolve(request(slot,opt,input.contextAt(slot.at)));
  if(hit.issue||hit.asset.providerId!==opt.providerId||!fits(slot,hit.asset))return;
  if(opt.classId==="public-paving"&&Math.abs(hit.asset.max.y-edge)>tolerance)return;
  stock.set(slot.id,hit.asset);
 }
 return {slots:result,stock};
}
