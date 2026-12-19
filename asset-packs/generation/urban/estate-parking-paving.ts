import { parseLocalId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Asset, ResolveRequest } from "../contracts";
import { assetResult, rejection } from "../resolver/assets";
import { clearWalk, type Slot } from "./pockets";
import { estateBankShortening, estateThroatLead, estateThroatMouth, longEstatePockets, type EstateBankSize } from "./long-estate-pockets";
import { aggregate } from "../terrain/aggregate";
import { snowCover } from "../terrain/season";

/** Internal profile of a signed housing compound, never an editor preset. */
export const estateParkingLayout = "estate-parking";
export const longCourtLayout = "long-estate-parking";
export const longCourtLead = estateThroatLead;
export const longCourtMinimum = 32.64;
export const longRunForBank=(spaces:EstateBankSize)=>longCourtMinimum-estateBankShortening(spaces);
export const estateParkingRise = .23;
export const estateAisle = 6.04;
export const estateBayWidth = 2.68;
export const estateBayLength = 5.12;
export const estateBayPitch = 5.56;
export const estateCourtDepth = estateAisle + 2 * estateBayWidth;
export const estateCourtWidths = [21.42,20.94,20.47] as const;
export const bayStart=.15;
// Six full-size perpendicular stalls use length across the bank, not down
// it. Reserve the turn at the rear before either front is subdivided.
export const crossBayStart=2.44, crossEstateCourtWidth=estateAisle+2*estateBayLength;
export const crossCourtRun=crossBayStart+6*estateBayWidth+11.92;
function crossEstatePockets(run:number,far:boolean){
  const half=estateAisle/2,outer=crossEstateCourtWidth/2,start=crossBayStart;
  const end=start+6*estateBayWidth,stop=run-.72;
  const parking:ReturnType<typeof tile>[]=[], paint:ReturnType<typeof tile>[]=[],turn:ReturnType<typeof tile>[]=[], ground:ReturnType<typeof tile>[]=[],curbs:ReturnType<typeof tile>[]=[],walls:ReturnType<typeof tile>[]=[];
  for(const sign of [-1,1]){
    const low=Math.min(sign*half,sign*outer),high=Math.max(sign*half,sign*outer);
    parking.push(tile(start,end,low,high));
    turn.push(tile(end,run,low,high));
    walls.push(wall(start,sign*outer,stop,sign*outer),wall(stop,sign*outer,stop,sign*half));
    const toe=sign*(half+.18), edge=sign*(outer-.18), q0=Math.min(toe,edge),q1=Math.max(toe,edge);
    ground.push(tile(.28,start-.16,q0,q1,.035));
    for(const z of [q0,q1-.13]){
      const lo=.22,hi=start-.08,y=.283,bottom=.035,t=.13;
      curbs.push(tile(lo,hi,z,z+t,y),
        [[lo,bottom,z],[hi,bottom,z],[hi,y,z],[lo,y,z]],
        [[hi,bottom,z+t],[lo,bottom,z+t],[lo,y,z+t],[hi,y,z+t]],
        [[lo,bottom,z+t],[lo,bottom,z],[lo,y,z],[lo,y,z+t]],
        [[hi,bottom,z],[hi,bottom,z+t],[hi,y,z+t],[hi,y,z]]);
    }
    const y=estateParkingRise+.0016;
    for(let i=0;i<=6;i++){
      const s=start+i*estateBayWidth;
      if(far)paint.push(tile(s-.032,s+.032,low+.10,high-.10,y));
      else for(const [a,b] of [[.10,2.38],[2.54,estateBayLength-.10]])paint.push(tile(s-.032,s+.032,low+a!,low+b!,y));
    }
  }
  return {parking,paint,turn,ground,curbs,walls,stop,shoulders:[],batter:[]};
}

type P = readonly [x:number, y:number, z:number];
type Colour = readonly [number,number,number];

/** @param r - Resolved offer backed by a signed driveway. @returns A
 * six-metre aisle, five or six full parallel bays and an unpainted turning cheek.
 * Tighter ends have two rather than three bays. The adjacent household
 * path is intentionally not among these surfaces. */
export function estateParkingPaving(r:ResolveRequest) {
  const {layout,width,side,shortBank}=r.params??{};
  if(layout!==estateParkingLayout || r.strictEra==="medieval" || r.context?.region!=="russia" ||
    (r.context.era!==undefined && r.context.era!=="modern") ||
    (r.context.landUse!==undefined && r.context.landUse!=="residential" && r.context.landUse!=="mixed") ||
    typeof width!=="number" || !estateCourtWidths.some(w=>w===width) ||
    (side!==-1 && side!==1) || (shortBank!==-1&&shortBank!==0&&shortBank!==1) || (shortBank===0)!==(width>=21) ||
    Object.keys(r.params??{}).some(k=>!["layout","width","side","shortBank"].includes(k)))
    return rejection(r,"conflict","Estate parking needs an owned modern residential receiver and full-size stalls.");
  const mirror=side, halfWidth=width/2;
  const meshes:GalleryMesh[]=[];
  const wet=r.context?.wetness??0,snow=r.context?.snow??0,g=.459-.11*wet+.08*snow;
  function emit(name:string,material:string,colour:Colour,faces:readonly (readonly[P,P,P,P])[],up:boolean) {
    const part=parseLocalId(name,"/paving"),pos:number[]=[],idx:number[]=[];
    for(const face of faces) {
      const a=pos.length/3;
      for(const [x,v,z] of face)pos.push(-mirror*(x-halfWidth),v,z);
      if(mirror===-1)idx.push(a,a+1,a+2,a,a+2,a+3);
      else idx.push(a,a+2,a+1,a,a+3,a+2);
    }
    meshes.push({part,material,color:colour,stock:"asphalt",metallic:0,roughness:.93,
      positions:new Float32Array(pos),indices:new Uint32Array(idx),
      ...(up&&{normals:new Float32Array(pos.length).map((_,i)=>i%3===1?1:0)}),
      surfaces:[{part,slot:part,firstIndex:0,indexCount:idx.length}]});
  }
  const f=estateFaces(width,shortBank? [shortBank<0?2:3,shortBank>0?2:3]:[3,3], r.lod===2);
  emit("estate-drive","service-lane",[g,g-.01,g-.023],f.aisle,true);
  const {beds,turn,paint,walls}=f;
  emit("estate-bays","service-bay",[g-.037,g-.048,g-.056],beds,true);
  emit("estate-turning-cheek","service-lane",[g+.018,g+.004,g-.009],turn,true);
  emit("estate-edge","estate-asphalt-edge",[.30,.287,.26],walls,false);
  // Paint contributes no roof, slab depth, wheels contact or clipping profile.
  emit("estate-stall-lines","estate-stall-lines",[.84,.82,.754],paint,true);
  return assetResult(r,"base.public-paving",{layout,width,side,shortBank,bays:shortBank?5:6,
    aisle:estateAisle,stallWidth:estateBayWidth,stallLength:estateBayLength},meshes,0,{x:0,y:0,z:0});
}

const tile=(s0:number,s1:number,z0:number,z1:number,y=estateParkingRise):readonly[P,P,P,P]=>
  [[s0,y,z0],[s0,y,z1],[s1,y,z1],[s1,y,z0]];
const wall=(s0:number,z0:number,s1:number,z1:number):readonly[P,P,P,P]=>
  [[s0,-.045,z0],[s0,estateParkingRise,z0],[s1,estateParkingRise,z1],[s1,-.045,z1]];

/** @param run - Measured hard length from the circuit's internal throat.
 * @param rows - Bay counts facing each other. @param far - Coarser paint
 * pattern only. @returns One shared set of real hard and optical surfaces
 * for T-fed returning courts and straight-fed larger residential groups. */
function estateFaces(run:number,rows:readonly[number,number],far:boolean){
  const half=estateAisle/2,edge=estateCourtDepth/2;
  const aisle=[tile(0,run,-half,half)];
  const beds:(readonly[P,P,P,P])[]=[],paint:(readonly[P,P,P,P])[]=[],turn:(readonly[P,P,P,P])[]=[];
  const walls=[wall(0,edge,0,half),wall(0,-half,0,-edge),wall(run,-edge,run,edge),
    wall(0,-edge,run,-edge),wall(run,edge,0,edge)];
  for(const bank of [-1,1] as const){
    const n=rows[bank<0?0:1],z0=Math.min(bank*half,bank*edge),z1=Math.max(bank*half,bank*edge);
    const end=bayStart+(n-1)*estateBayPitch+estateBayLength;
    beds.push(tile(0,end,z0,z1));
    turn.push(tile(end,run,z0,z1));
    for(let i=0;i<n;i++){
      const start=bayStart+i*estateBayPitch,next=start+estateBayLength;
      const a=z0+.043,b=z1-.043,paintY=estateParkingRise+.0016;
      paint.push(tile(start,start+.074,a,b,paintY),tile(next-.074,next,a,b,paintY));
      const rear=bank>0?b:a;
      const runs=far?[[0,estateBayLength]]:[[0,2.13],[2.25,4.005],[4.12,estateBayLength]];
      for(const [from,to] of runs)if(from!==undefined&&to!==undefined)
        paint.push(tile(start+from,start+to,rear-.030,rear+.030,paintY));
      const nose=bank>0?a:b;
      for(const end of [start,next-.31])paint.push(tile(end,end+.31,nose-.034,nose+.034,paintY));
    }
  }
  return {aisle,beds,paint,turn,walls};
}

/** @param r - Straight-fed whole estate with a real signed public walk.
 * @returns The same native bay kit with measured full-size spaces and a deliberately
 * unmarked terminal, a tapered private throat and an independent table at
 * the existing sidewalk grade. Near/Far preserve every physical joint. */
export function longParkingPaving(r:ResolveRequest){
  const {layout,run,apron,markings,edgeVariant,perBank,crossBays}=r.params??{};
  const cross=crossBays===true;
  const spaces:EstateBankSize=perBank===3||perBank===4||perBank===6?perBank:5;
  const shorter=estateBankShortening(spaces);
  if(layout!==longCourtLayout||r.strictEra==="medieval"||r.context?.region!=="russia"||
    (r.context.era!==undefined&&r.context.era!=="modern")||
    (r.context.landUse!==undefined&&r.context.landUse!=="residential"&&r.context.landUse!=="mixed")||
    typeof run!=="number"||typeof apron!=="number"||!Number.isFinite(run+apron)||run<(cross?crossCourtRun:longRunForBank(spaces))||run>43||
    (crossBays!==undefined&&(!cross||perBank!==6))||
    (perBank!==undefined&&perBank!==3&&perBank!==4&&perBank!==6)||
    apron<3.2||apron>6.8||(markings!==undefined&&markings!==0&&markings!==1)||
    typeof edgeVariant!=="number"||!Number.isInteger(edgeVariant)||edgeVariant<0||edgeVariant>31||
    Object.keys(r.params??{}).some(k=>!["layout","run","apron","markings","edgeVariant","perBank","crossBays"].includes(k)))
    return rejection(r,"conflict","Large estate parking needs a full signed residential lot.");
  const pivot=(run-longCourtLead-apron)/2,f=estateFaces(run,[spaces,spaces],r.lod===2);
  const top=estateParkingRise,half=estateAisle/2,entrance=-longCourtLead,street=entrance-apron;
  const wide=cross?crossEstatePockets(run,r.lod===2):undefined;
  const edge=wide??longEstatePockets(run,(r.seed+edgeVariant*811)>>>0,spaces);
  const walkEdge=entrance-clearWalk;
  const wet=r.context?.wetness??0,snow=r.context?.snow??0,g=.459-.11*wet+.08*snow;
  const meshes:GalleryMesh[]=[];
  function emit(name:string,material:string,colour:Colour,faces:readonly (readonly[P,P,P,P])[],up:boolean,
    stock:GalleryMesh["stock"]=material==="service-table"?"paving":material==="garden-soil"?undefined:"asphalt",grain=false){
    if(!faces.length)return;
    const part=parseLocalId(name,"/paving"),pos:number[]=[],idx:number[]=[],uv:number[]=[];
    for(const face of faces){
      const a=pos.length/3;
      // Rotating the standard bay rectangles from +X onto -Z is an
      // orientation-preserving transform. Keep the actual upward winding.
      for(const [s,y,z] of face){pos.push(z,y,pivot-s);if(grain)uv.push(z/2.7,s/2.7);}
      idx.push(a,a+1,a+2,a,a+2,a+3);
    }
    meshes.push({part,material,color:colour,...(stock!==undefined&&{stock}),metallic:0,roughness:.93,
      ...(grain&&r.lod<2&&{surfaceMap:aggregate("soil",uv)}),
      positions:new Float32Array(pos),indices:new Uint32Array(idx),
      ...(up&&{normals:new Float32Array(pos.length).map((_,i)=>i%3===1?1:0)}),
      surfaces:[{part,slot:part,firstIndex:0,indexCount:idx.length}]});
  }
  const mouth=estateThroatMouth;
  emit("estate-drive","service-lane",[g-.037,g-.048,g-.056],[tile(0,edge.stop,-half,half),tile(street,walkEdge,-mouth,mouth),
    [[entrance,top,-mouth],[entrance,top,mouth],[0,top,half],[0,top,-half]]],true);
  emit("estate-walk-crossing","service-table",[.62,.60,.58],
    [tile(walkEdge,entrance,-2.8,2.8),tile(street,walkEdge,-2.8,-mouth),tile(street,walkEdge,mouth,2.8)],true);
  emit("estate-bays","service-bay",[g+.020,g+.012,g-.004],edge.parking,true,"asphalt");
  emit("estate-flush-shoulder","service-bay",[g+.037,g+.006,g-.039],edge.shoulders,true,"gravel",true);
  emit("estate-turning-cheek","service-lane",[g-.025,g-.040,g-.056],edge.turn,true);
  const cover=.86*snowCover(snow,.57);
  emit("estate-pocket-soil","garden-soil",[.29+.48*cover,.415+.38*cover,.237+.56*cover],edge.ground,false,undefined,true);
  emit("estate-pocket-curb","estate-weathered-kerb",[.59,.563,.51],edge.curbs,false,"concrete");
  // Only the two tight entry faces become a permeable graded shoulder.
  // Keep the outside structural slab walls, markings and drivable chart.
  emit("estate-throat-batter","estate-compacted-gravel",[g-.034,g-.063,g-.104],edge.batter,false,"gravel",true);
  emit("estate-edge","estate-asphalt-edge",[.30,.287,.26],
    wide?.walls??[wall(0,-5.70,28.10-shorter,-5.70),wall(28.10-shorter,5.70,0,5.70)],false);
  if(markings!==0)emit("estate-stall-lines","estate-stall-lines",[.84,.82,.754],wide?.paint??f.paint,true);
  return assetResult(r,"base.public-paving",{layout,run,apron,bays:2*spaces,...(perBank!==undefined&&{perBank}),rise:top,aisle:estateAisle,
    stallWidth:estateBayWidth,stallLength:estateBayLength,edgeVariant,...(cross&&{crossBays:true}),...(markings!==undefined&&{markings})},meshes,0,{x:0,y:0,z:0});
}

/** @param slot - Sold reservation. @param a - Native stock at the current
 * detail tier. @returns Whether this is the exact measured deck contract. */
export function estateParkingStockFits(slot:Slot,a:Asset) {
  return a.providerId==="base.public-paving"&&a.params.layout===estateParkingLayout&&a.params.bays===(slot.options[0]?.params?.shortBank?5:6)&&
    Math.abs(a.max.x-a.min.x-slot.width)<1e-4&&Math.abs(a.max.z-a.min.z-slot.depth)<1e-4&&
    a.max.y<=estateParkingRise+.002&&["estate-drive","estate-bays","estate-turning-cheek","estate-stall-lines"]
      .every(n=>a.meshes.some(m=>m.part===n&&m.indices.length>0));
}
