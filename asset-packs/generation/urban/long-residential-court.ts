import type { Asset, Context, PageInput, Surface } from "../contracts";
import { dice, owner } from "../core";
import { panelDoors, regionalOffer, regionalSkyline } from "../resolver/regional";
import { residentialGate } from "./court-access";
import { estateCourtDepth, crossEstateCourtWidth, crossCourtRun, estateParkingRise, longCourtLayout, longCourtLead, longRunForBank } from "./estate-parking-paving";
import type { Parcel } from "./frontage";
import { enlargeRoomyLawn, roomyBarStation, roomyEstateOptions, type RoomyEstate } from "./roomy-estate-layout";
import { corners, offset, relative } from "./metric";
import type { QuarterRequest } from "./panel-corner";
import { innerYardStockFits } from "./inner-yard";
import type { EstateBankSize } from "./long-estate-pockets";
import type { EstateParkingHome } from "./estate-parking-demand";
import { longEstateYard } from "./long-estate-yard";
import { clearWalk, type Kind, type Slot } from "./pockets";

/** Default parcel is immutable; only this complete lease can read the
 * optional deeper, separately checked buildable half-block. */
export function motorEstateLand(lot:Parcel):Parcel{
  return lot.spaciousEstate?{...lot,...lot.spaciousEstate}:lot;
}

export const longResidentialCourt = ":long-residential-court:";
const sidePath = 1.94;
const driveway = 5.6;
const coreMargin = .19;
const forbidden = ["service","industrial"] as const;

/** A whole court may change building disposition only within existing
 * signed developed land, never by dropping parking into a park or moving
 * an authored object already promised to that part of the editor drawing. */
function accepts(c:Context,lot:Parcel){
  return c.region==="russia"&&(c.era===undefined||c.era==="modern")&&
    (c.landUse===undefined||c.landUse==="residential"||c.landUse==="mixed")&&
    (c.centrality??lot.centerScore)<.76&&(c.density??lot.density)>=.65&&
    (c.industry??0)<.42&&(c.urbanDetail??1)>=.74;
}

type CourtHomes = readonly [EstateParkingHome,EstateParkingHome];
type Range = Readonly<{x0:number;x1:number;z0:number;z1:number}>;

/** @param lot - Spacious signed residential land, measured before its
 * building plans have occupied it. @param input - Local overrides, native
 * road owner and approved site map. @param ground - Dry supporting soil.
 * @param request - Actual native panel inventory request, including all
 * size and house parameters used for the height and stair check.
 * @returns One long motor court with two independently approachable
 * building bars, separate side/rear paths and a playable family yard. A
 * genuinely deep lot fits all of these without widening every property.
 * This is a different planting and housing arrangement, not a rescaled
 * older U-court, and it consumes no neighboring reservation. */
export function longMotorCourt(lot:Parcel,input:PageInput,ground:Surface,request:QuarterRequest,
  space?:EstateBankSize, homes?: CourtHomes, cross=false){
  const ordinary=fitMotorCourt(lot,input,ground,request,undefined,space,homes,cross);
  // Never let an optional spread erase a complete already feasible group.
  // In particular, keep plot, bank and stock roles of the compact plan.
  if(!ordinary)return;
  for(const roomy of roomyEstateOptions(lot,input,ground,(cross?crossEstateCourtWidth:estateCourtDepth)/2+.24+sidePath)){
    const spread=fitMotorCourt(lot,input,ground,request,roomy,space,homes,cross);
    if(spread)return spread;
  }
  return ordinary;
}

/** The same checked yard stock at ordinary or room-first building stations. */
function fitMotorCourt(lot:Parcel,input:PageInput,ground:Surface,request:QuarterRequest,roomy?:RoomyEstate, space:EstateBankSize=5, homes?:CourtHomes, cross=false){
  const minimum=cross?crossCourtRun:longRunForBank(space),courtDepth=cross?crossEstateCourtWidth:estateCourtDepth;
  if(cross&&(space!==6||!homes||lot.width<56))return;
  if(!lot.driveFront||!lot.panelPairFront||lot.court||lot.courtLink||lot.ribbon||lot.village||lot.green||
    lot.recreation||lot.exposed||lot.returns.length||lot.bench||lot.terraceCourt||lot.isolatedWalk||
    lot.roadWidth<8.8||lot.roadWidth>11.4||lot.width<37||lot.depth<minimum+longCourtLead+2.18||
    !lot.kerbReach||!accepts(lot.context,lot)||input.signal?.aborted)return;
  const {at:origin,yaw,width,depth,pavingWidth}=lot;
  const bounds={low:-depth/2,land:depth/2},apron=lot.verge+lot.kerbReach;
  if(apron<3.2||apron>6.8||pavingWidth<width)return;
  const street=bounds.land+apron;
  const trail=courtDepth/2+.24;
  const pathEnd=trail+sidePath;
  const crossLow=bounds.low+.22,crossHigh=crossLow+clearWalk;
  const run=bounds.land-longCourtLead-crossHigh-.07;
  if(run<minimum||run>43)return;
  const stop=bounds.land-longCourtLead-run;
  const signed=owner(origin), height=ground.groundAt(origin);
  const at=(x:number,z:number)=>offset(origin,yaw,x,z);
  const key=lot.id+longResidentialCourt;
  const draw=(s:string)=>dice(input.map.seed,key+s);
  const first=draw("bank")<.5?-1:1;
  const pieces:Slot[]=[];

  /** A tight actual bounding box covers non-world-local rotations. Survey
   * each imposed box at metre steps so little masks still inform the mesh. */
  function hold(tag:string,r:Range,kind:Kind,step=0,turn=0):Slot|undefined {
    const w=r.x1-r.x0,d=r.z1-r.z0,x=(r.x0+r.x1)/2,z=(r.z0+r.z1)/2;
    if(w<.23||d<.23||r.z0<bounds.low-1e-7||r.z1>street+1e-7||
      Math.max(Math.abs(r.x0),Math.abs(r.x1))>(tag.startsWith("public-")?pavingWidth:width)/2+1e-7)return;
    const pivot=at(x,z), who=owner(pivot), loop=corners(pivot,yaw,w,d);
    if((!tag.startsWith("public-")&&(who.x!==signed.x||who.z!==signed.z))||
      input.protectedLand?.(loop)||input.landUseOverlap?.(loop,forbidden))return;
    const nx=Math.ceil(w/1.1),nz=Math.ceil(d/1.1);
    for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){
      const p=at(r.x0+w*i/nx,r.z0+d*j/nz);
      if(!accepts(input.contextAt(p),lot)||ground.waterAt(p)!==undefined||ground.wetDistance(p)<2||
        Math.abs(ground.groundAt(p)-height)>.020||Math.abs(ground.urbanLiftAt?.(p)??0)>1e-4||
        Math.abs(ground.urbanReliefAt?.(p)??0)>1e-4)return;
    }
    return {id:key+tag,at:pivot,width:w,depth:d,options:[kind],step,turn};
  }
  function pave(tag:string,x0:number,x1:number,z0:number,z1:number,entry=false){
    const slot=hold(tag,{x0,x1,z0,z1},{classId:"public-paving",params:{
      width:x1-x0,depth:z1-z0,rise:estateParkingRise,skew:0,side:1,
    }});
    if(!slot)return false;
    pieces.push(entry?{...slot,entrySpur:true}:slot);
    return true;
  }
  // More formal estates mark their stalls; an ordinary local motor court
  // can keep the same asphalt geometry entirely unpainted. An authored
  // finish wins without changing the route, stall or collision contract.
  const preference=lot.context.parkingMarkings;
  const marked=preference!==undefined?preference>=.5:(lot.context.cost??.44)>=.33;
  const markings=marked?preference===undefined?undefined:1:0;
  const parking=hold("parking",{x0:-courtDepth/2,x1:courtDepth/2,z0:stop,z1:street},
    {classId:"public-paving",params:{layout:longCourtLayout,run,apron,...(cross&&{crossBays:true}),...(space!==5&&{perBank:space}),edgeVariant:Math.floor(draw("parking-edge")*32),...(markings!==undefined&&{markings})}});
  if(!parking)return;
  // Reuse a single existing street cut only if a real walk occupies its
  // receiving bank. Both side paths join untouched native side wings.
  const gate=residentialGate(lot,input,origin,parking.at,at(0,street),first);
  if(!gate)return;
  pieces.push({...parking,gate,tightCrop:true});
  if(!pave("public-left",-pavingWidth/2,-driveway/2,bounds.land,street)||
    !pave("public-right",driveway/2,pavingWidth/2,bounds.land,street)||
    !pave("rear-walk",-pathEnd,pathEnd,crossLow,crossHigh))return;

  for(const hand of [-1,1] as const){
    const pathX0=hand<0?-pathEnd:trail,pathX1=hand<0?-trail:pathEnd;
    if(!pave("path"+hand,pathX0,pathX1,crossHigh,bounds.land))return;
    const cost=lot.context.cost??.44;
    const home=homes?.[hand<0?0:1];
    const lift=home?home.providerId==="russia.brezhnevka":
      hand!==first&&width>=41.2&&draw("height-renewal")<.34+.43*cost;
    const body=lift?10:9, pitch=lift?3.2:3.25, core=lift?3.05:2.85;
    const levels=home?.floors??(lift?7+Number(draw("height"+hand)>.45)*2:4+Number(draw("height"+hand)<.72));
    const sections=home?.entrances??2;
    if(sections<(lift&&cross?1:2)||sections>3)return;
    const singleTower=lift&&sections===1;
    // A short one-entry lift block can still carry full-depth balconies.
    // Keep its complete native shell inside the side boundary.
    const shellDepth=(2*pitch+core)*sections+1.24, shellWidth=body+2.92+(singleTower?.42:0);
    const x=hand*(width/2-(singleTower?shellWidth/2+.12:body/2+coreMargin+.35));
    const nominal=hand*first*Math.min(3.2,Math.max(1.05,(run-32)*.65+draw("setback"+hand)*1.7));
    const low=crossHigh+shellDepth/2+.06, high=bounds.land-shellDepth/2-.04;
    const z=roomy?roomyBarStation(roomy,hand,shellDepth,lot):
      home?(low>high?undefined:Math.min(high,Math.max(low,nominal))):nominal;
    if(z===undefined)return;
    const floors={...regionalOffer(lift?"lift-slab":"walk-up"),params:{
      sections,bays:1,bayWidth:pitch,coreWidth:core,depth:body,floors:levels,
      ...(lift?{annexDepth:0,stagger:0,coreStep:-.25,plinth:.44,porchDepth:1.2}:{plinth:.36,canopyDepth:1.12,stairRise:.20,rearRate:0}),
    }} satisfies Kind;
    // A built party-side facade cannot project private balconies through the lot edge.
    const shape=hold("bar"+hand,{x0:x-body/2-.49,x1:x+body/2+.49,z0:z-shellDepth/2,z1:z+shellDepth/2},
      floors,estateParkingRise,-hand*Math.PI/2);
    if(!shape)return;
    const building={...shape,width:shellWidth,perpendicular:true as const};
    const recipe=request(building,floors),doors=panelDoors(recipe),silhouette=regionalSkyline(recipe);
    if(!silhouette||doors?.length!==sections||Number(silhouette.width)>shellDepth-.5||
      doors.some(d=>Math.abs(x)-(d.approach[1]-.55) < pathEnd+.10))return;
    const padWidth=body+2*coreMargin,padLength=Number(silhouette.width)+.44;
    if(!pave("base"+hand,x-padWidth/2,x+padWidth/2,z-padLength/2,z+padLength/2))return;
    pieces.push(building);
    const edge=hand*(Math.abs(x)-padWidth/2);
    for(const [i,d] of doors.entries()){
      const doorZ=z+hand*d.approach[0], half=Math.max(1.68,Math.min(2.15,d.stairWidth))/2;
      if(Math.abs(edge)-pathEnd<.24||!pave("stair"+hand+"."+i,Math.min(hand*pathEnd,edge),Math.max(hand*pathEnd,edge),
        doorZ-half,doorZ+half,true))return;
    }
  }
  // Reserve the protected walking branch, play, rest and living edge before
  // the developer may replace the existing site with a ten-space court.
  const yard=longEstateYard(lot,input,ground,pieces,homes!==undefined);
  if(!yard)return;
  const green=roomy?enlargeRoomyLawn(lot,input,ground,roomy,pieces,yard):yard;
  return green?pieces.concat(green):undefined;
}

/** @param lot - Original admitted property boundary. @param slot - Any
 * member of the group. @param native - Current validated stock. @returns
 * No forged deck, missing pedestrian path or building reaching over an
 * adjoining lot. A missing child leaves the entire former site intact. */
export function longMotorStockFits(lot:Parcel,slot:Slot,native:Asset){
  if(slot.options[0]?.params?.layout===longCourtLayout){
    const markings=slot.options[0].params.markings;
    return native.providerId==="base.public-paving"&&native.params.layout===longCourtLayout&&native.params.bays===2*Number(slot.options[0].params.perBank??5)&&
      native.params.perBank===slot.options[0].params.perBank&&native.params.crossBays===slot.options[0].params.crossBays&&
      native.params.markings===markings&&native.params.edgeVariant===slot.options[0].params.edgeVariant&&
      Math.abs(native.max.x-native.min.x-slot.width)<.0001&&Math.abs(native.max.z-native.min.z-slot.depth)<.0001&&
      native.meshes.some(m=>m.part==="estate-stall-lines"&&m.indices.length>0)===(markings!==0)&&
      ["estate-drive","estate-bays","estate-turning-cheek","estate-walk-crossing","estate-pocket-soil","estate-pocket-curb"].every(part=>
        native.meshes.some(m=>m.part===part&&m.indices.length>0));
  }
  if(!innerYardStockFits(slot,native))return false;
  if(slot.options[0]?.classId!=="apartment")return true;
  const base=relative(lot.at,lot.yaw,slot.at),a=native.anchor;
  const turn=(slot.turn??0)-(native.frontYaw??0);
  return [native.min.x,native.max.x].every(x=>[native.min.z,native.max.z].every(z=>{
    const q=offset(base,turn,x-(a?.x??0),z-(a?.z??0));
    return Math.abs(q.x)<=lot.width/2+.0001&&Math.abs(q.z)<=lot.depth/2+.0001;
  }));
}
