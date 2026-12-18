import type { Asset, Context, XZ } from "../contracts";
import { compactEquipment, compactWorkyard } from "./compact-workyard";
import type { Parcel } from "./frontage";
import { offset, relative } from "./metric";
import type { Slot } from "./pockets";
import { staffWalkHalf } from "./industrial-staff";

const tag = ":logistics-yard:";

/** @param id - Stable world occurrence. @returns Whether this is the
 * certified motor approach of an otherwise vacant logistics plot. */
export const logisticsApproachId = (id:string) => id.endsWith(tag+"approach");
/** @param id - Stable world occurrence. @returns Whether this is an open
 * weather-protected working bay, not a bus stop or factory building. */
export const logisticsRoofId = (id:string) => id.includes(tag+"cover:");
/** @param id - Stable world occurrence. @returns Whether handled stock
 * needs certified clearance below its own cover as well as the yard slab. */
export const logisticsCargoId = (id:string) => id.includes(tag+"under-cover:");

/** @param lot - A wholly industrial, otherwise unoccupied signed frontage.
 * @param context - Effective contextual controls at its measured centre.
 * @param pick - Stable purpose/fabrication random stream, independent of LOD.
 * @param padWidth - Width of the actual heavy deck inside the property (m).
 * @param rise - Height of the actual support deck (m).
 * @param apron - Original frontage’s native motor feeding contract.
 * @param free - Whether the separately supported staff flank is protected by this lease.
 * @param owns - Whether a cargo or pavement anchor shares its signed projection owner.
 * @returns One compact loading/exchange precinct, not a lorry warehouse.
 * Use reusable industrial-grade canopy legs, no passenger seating or invented
 * door mesh. Short lots keep the original clear reversing lane instead of
 * shrinking an 18 m hall below the building provider's physical domain. */
export function logisticsYard(lot:Parcel,context:Context,pick:(tag:string)=>number,
  padWidth:number,rise:number,apron:(front:number,id:string)=>Slot,
  free:(point:XZ,width:number,length:number)=>boolean,owns:(p:XZ)=>boolean):Slot[]|undefined {
  const {at,yaw,id,depth}=lot;
  const old=pick("exchange-fabric")>(context.cost??.49);
  const trade=pick("exchange-use")<.50;
  const sign=pick("exchange-staff")<.5?-1:1;
  const edge=padWidth/2;
  const bays=Math.min(6,Math.floor((edge-4.1)/1.63));
  const pitch=trade?1.48:1.58,span=bays*pitch;
  const crownWidth=span+.64;
  const staffX=sign*(edge-crownWidth/2-.48);
  const nose=depth/2-2.4,roofZ=-depth/2+3.66;
  const site=apron(nose,tag+"approach");
  const offer=site.options[0],raw=offer?.params;
  if(!offer||!raw||bays<3||Math.abs(staffX)-crownWidth/2<3.8)return;
  const reach=Number(raw.apron),forward=depth/2+reach;
  const serviceDepth=trade?2.76:2.64;
  const staffFrom=roofZ+serviceDepth/2-.18;
  if(!free({x:staffX,z:(staffFrom+forward)/2},2*staffWalkHalf,forward-staffFrom))return;
  const drive:Slot={...site,options:[{...offer,params:{
    ...raw,staffX,staffStart:staffFrom-reach/2,
  }}]};
  /** @param role - Stable side of the compound and use under its roof.
   * @param x - Location clear of the truck lane. @param staff - Worker-side structure.
   * @returns Separate roofed service station on real grade, with its own posts. */
  const covered=(role:string,x:number,staff:boolean):Slot=>({
    id:id+tag+"cover:"+role,at:offset(at,yaw,x,roofZ),width:crownWidth,depth:serviceDepth+.64,
    step:rise,tightCrop:true,
    options:[{classId:"shelter",providerId:"streetscape.shelter",params:{
      bays,pitch,depth:serviceDepth,height:staff?2.95:3.32,crown:trade?.06:.15,lean:trade?.16:.06,
      gauge:old?.135:.115,thickness:.065,overhang:.26,frame:"metal",roof:"metal",
      glazing:"metal",round:false,back:false,left:false,right:false,mullions:0,markers:0,
      leanRail:false,canopyLights:staff?1:0,metal:old?0x696e66:0x4a5e60,trim:0x59635e,
      wear:old?.34:.17,
    }}],
  });
  const roofs=[covered("crew",staffX,true),covered(trade?"plant-service":"materials",-staffX,false)];
  // Reserve real warehouse material under the cargo canopy. Neither a
  // pipe cradle nor a back-to-back distribution cabinet enters the crew
  // walkway. Half-length stays clear of the rear post line in every bay.
  const cargo:Slot[]=[-1,1].map((side,n)=>({
    id:id+tag+"under-cover:"+String(n),
    at:offset(at,yaw,-staffX+side*1.1,roofZ+.03),width:trade?1.30:1.0,depth:trade?1.24:2.46,
    step:rise,tightCrop:true,
    options:[trade?{classId:"service-cabinet",providerId:"utilities.service-cabinet",params:{
      width:1.15,depth:.76,height:n===0?1.62:1.48,bays:2,hinge:2,hood:.08,plinth:.16,
      body:old?0x69716a:0x66777a,trim:0x989889,indicators:0,emission:0,stripe:false,
    }}:{classId:"pipe-section",providerId:"utilities.pipe-section",params:{
      length:1.95+.10*n,radius:n===0?.285:.235,keeper:true,pads:.43,bands:2,
      front:"flange",rear:n===0?"bell":"plain",body:old?0x7b7367:0x637573,
      trim:0x52625d,rise:.13,frontBolts:8,rearBolts:8,
    }}],
  }));
  if(![drive,...roofs,...cargo].every(s=>owns(s.at)))return;
  const gear=compactWorkyard(lot,nose,padWidth,rise,!trade,old,key=>pick("exchange:"+key),owns,staffX);
  // Opt-in for a complete operating site, not a single shade or empty slab.
  return gear.filter(s=>compactEquipment(s.id)).length===2?[drive,...roofs,...cargo,...gear]:undefined;
}

/** @param asset - Independently resolved shelter stock.
 * @returns Actual supported metal framework and roof at this presentation tier. */
export function logisticsRoofBuilt(asset:Asset):boolean {
  const part=(key:string)=>asset.meshes.some(m=>m.indices.length>0&&
    (m.part.includes(key)||m.surfaces?.some(s=>s.indexCount>0&&s.part.includes(key))));
  return asset.providerId==="streetscape.shelter"&&Math.abs(asset.min.y)<.001&&
    asset.max.y>2.75&&asset.max.y<4.2&&part("roof")&&part("post");
}

/** @param pad - The real drive and independent native staff strip.
 * @param roof - The retained staff-side weather roof.
 * @param stock - Assets already resolved for the whole programme.
 * @param yaw - Signed street-facing parcel frame.
 * @returns A supported staff path under its own open front, separate from
 * the vehicular feed across the entire installed right of way. */
export function logisticsStaffJoint(pad:Slot,roof:Slot,stock:ReadonlyMap<string,Asset>,yaw:number):boolean {
  const paving=stock.get(pad.id),cover=stock.get(roof.id),p=pad.options[0]?.params;
  if(!paving||!cover||!p||paving.frontYaw||cover.frontYaw||cover.anchor?.x||cover.anchor?.z)return false;
  const leg=relative(pad.at,yaw,roof.at),x=Number(p.staffX),near=Number(p.staffStart);
  const height=Number(p.rise),far=Number(p.depth)/2;
  if(Math.abs(leg.x-x)>.001||near-leg.z>cover.max.z-.02||near-leg.z<cover.min.z||
    Math.abs(x)-staffWalkHalf<4.3)return false;
  const walk=paving.meshes.find(m=>m.part==="staff-walk"&&m.indices.length>0);
  if(!walk)return false;
  const vertices=Array.from(walk.indices,i=>[Number(walk.positions[3*i]),Number(walk.positions[3*i+1]),Number(walk.positions[3*i+2])] as const)
    .filter(([,y])=>Math.abs(y-height)<.001);
  const line=(z:number)=>[-staffWalkHalf,staffWalkHalf].every(s=>
    vertices.some(v=>Math.abs(v[0]-x-s)<.001&&Math.abs(v[2]-z)<.001));
  return line(near)&&line(far);
}
/** @param roof - The dedicated cargo-side roof, not the crew structure.
 * @param loads - Exactly two independent bearing-supported loads.
 * @param stock - Native assets resolved for this parcel.
 * @param yaw - Lots use +Z toward the signed road.
 * @returns Whether actual cargo remains on the open front of its own bay,
 * between the end posts and clear of the rear column line. */
export function logisticsCargoJoint(roof:Slot,loads:readonly Slot[],stock:ReadonlyMap<string,Asset>,yaw:number):boolean {
  const canopy=stock.get(roof.id);
  const p=roof.options[0]?.params;
  if(!p||!canopy||loads.length!==2)return false;
  const openWidth=Number(p.bays)*Number(p.pitch)/2-.24;
  const clearDepth=Number(p.depth)/2-.12;
  const eaves=Number(p.height)-.18;
  return loads.every(s=>{
    const a=stock.get(s.id),q=relative(roof.at,yaw,s.at);
    return !!a&&!a.frontYaw&&!a.anchor?.x&&!a.anchor?.z&&Math.abs(a.min.y)<.001&&a.max.y<eaves&&
      q.x+a.min.x> -openWidth&&q.x+a.max.x<openWidth&&
      q.z+a.min.z> -clearDepth&&q.z+a.max.z<clearDepth;
  });
}
