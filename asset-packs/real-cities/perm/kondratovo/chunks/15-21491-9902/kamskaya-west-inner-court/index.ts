import type {Survey,XYZ,XZ,Ink} from "../../../../../construction/observed-model";
import {deciduousCrown} from "../../../../../construction/multi-stem-deciduous";
import {kamskayaCourtMappedEntrances,kamskayaLongApartment} from "./g105865500";
import {kamskayaPaleBrickCourt} from "./g105875579";
import house from "./g105865500.source.json";
import front from "./g105875579.source.json";
import data from "./grounds.generated.json";

export const kamskayaWestInnerCourtCards=[kamskayaLongApartment.card,kamskayaPaleBrickCourt.card] as const;
export const kamskayaWestInnerCourtEvidence={...data.sources,
 entrance:kamskayaCourtMappedEntrances,roadWidthM:data.roadWidthFallbackM,walkWidthM:data.walkWidthFallbackM};
const owner="x2-z4";
type Bounds=readonly [number,number,number,number];
const bounds:Record<string,Bounds>={[owner]:[212,383,274.5,461.5]};
const grounds=data.cells as Readonly<Record<string,Readonly<Record<string,number[][][]>>>>;
function keep(id:string,x:number,z:number){
 const b=bounds[id];bounds[id]=b?[Math.min(b[0],x),Math.min(b[1],z),Math.max(b[2],x),Math.max(b[3],z)]:[x,z,x,z];
}
for(const [id,p] of Object.entries(grounds))for(const tri of Object.values(p).flat())for(const xy of tri)keep(id,xy[0]!,xy[1]!);
export const kamskayaWestInnerCourtBounds=Object.freeze(bounds);

/** Preserve the actual tile fragments. A 4-cm thin closure below their roof
 * line is local to the already-existing owner, not a rescaled footprint. */
function seam(s:Survey,src:typeof house|typeof front){
 const R=(part:number)=>src.parts[part]!.polys[0]!.rings[0]!;
 const w=R(0).filter(p=>p[0]===24352).sort((a,b)=>a[1]!-b[1]!);
 const e=R(1).filter(p=>p[0]===24356).sort((a,b)=>a[1]!-b[1]!);
 const at=(p:number[],y:number):XYZ=>[p[0]!/100,y,p[1]!/100],h=src.parts[0]!.h;
 const key="kondratovo.kamskayaInnerCourt.seam."+src.id;
 s.quad(key+".top","sourceTileSeam","weatheredAnthraciteRoof",at(w[0]!,h),at(e[0]!,h),at(e[1]!,h),at(w[1]!,h),[0,1,0]);
 for(const j of [0,1] as const)
  s.quad(key+".end"+j,"sourceTileSeam","pale",at(w[j]!,.014),at(e[j]!,.014),at(e[j]!,h),at(w[j]!,h),[0,0,j?1:-1]);
}
const greenTufts=[
 {at:[217.7,408.5] as XZ,size:[.83,.56,.63] as XYZ,phase:.81},
 {at:[226.0,410.9] as XZ,size:[.79,.52,.65] as XYZ,phase:1.30},
 {at:[245.6,419.2] as XZ,size:[.89,.64,.71] as XYZ,phase:2.53},
 {at:[254.1,422.3] as XZ,size:[.78,.44,.62] as XYZ,phase:3.60},
];
const buildingShrubGroups=[
 {at:[257.86,440.16] as XZ,scale:.96,seed:.3},
 {at:[259.50,440.56] as XZ,scale:1.04,seed:1.16},
 {at:[261.36,441.19] as XZ,scale:1.27,seed:2.2},
 {at:[262.67,442.02] as XZ,scale:.84,seed:4.03},
] as const;
function winterWildShrubs(s:Survey){
 // The low tangled band grows against the pale lower wall between the
 // observed doors. It is localized (not repeated on every source facade).
 for(const [i,p] of buildingShrubGroups.entries()){
  const [x,z]=p.at;
  for(let j=0,n=s.lod==="near"?8:s.lod==="mid"?5:3;j<n;j++){
   const a=p.seed+2.40*j;
   const height=p.scale*(.34+.31*(1+Math.cos(a*1.7))),dx=p.scale*.56*Math.sin(a),dz=p.scale*.37*Math.cos(a);
   if(s.lod!=="far")s.rod("kondratovo.kamskayaInnerCourt.understorey.branch"+i+"."+j,"deciduousTwigs","bark",
    [x,.013,z],[x+dx,height*1.35,z+dz],.024,.008,4);
   deciduousCrown(s,"kondratovo.kamskayaInnerCourt.understorey.crown"+i+"."+j,
    [x+dx,height,z+dz],[p.scale*.31,p.scale*.36,p.scale*.28],a,j%3===0?"canopyLeafTip":"canopyOlive",true);
  }
 }
}

function courtWalk(s:Survey,P:XZ,i:number){
 // Short surveyed-point-to-drive approaches, not a new mapped footway.
 const [x,z]=P,far:XZ=[x-1.42,z+3.36],u:XZ=[.937,.349];
 const at=(p:XZ,d:number):XYZ=>[p[0]+u[0]*d,.046,p[1]+u[1]*d];
 s.quad("kondratovo.kamskayaInnerCourt.doorWalk"+i,"doorApproach","pavement",at(P,-.54),at(P,.54),at(far,.54),at(far,-.54),[0,1,0]);
}
/** Non-structural accents can be skipped in overview without removing source roads. */
export function drawKamskayaWestInnerCourt(s:Survey,id?:string,showBuildings=true,detail=true):number{
 const ink:Record<string,readonly [Ink,number]>={road:["roadWingTarmac",.025],pedestrianLink:["footwayLinkPaving",.043],turf:["roadsideTurf",.018]};
 for(const [key,data] of Object.entries(grounds)){
  if(id!==undefined&&key!==id)continue;
  for(const [category,tris] of Object.entries(data)){
   const [tone,y]=ink[category]!;
   for(const [a,b,c] of tris){
    const at=(q:number[]):XYZ=>[q[0]!,y,q[1]!];
    s.tri("kondratovo.kamskayaInnerCourt."+category+"."+key,category,tone,at(a!),at(b!),at(c!),[0,1,0]);
   }
  }
 }
 if(id!==undefined&&id!==owner)return 0;
 if(detail){
  winterWildShrubs(s);
  for(const [i,d] of kamskayaCourtMappedEntrances.entries())courtWalk(s,d.at,i);
  for(const [i,p] of greenTufts.entries())deciduousCrown(s,"kondratovo.kamskayaInnerCourt.shrub"+i,[p.at[0],p.size[1]*.83,p.at[1]],
   p.size,p.phase,i%2===0?"canopyOlive":"canopyCool",true);
 }
 if(!showBuildings)return 0;
 kamskayaLongApartment.place(s,detail?"panorama":"archive");kamskayaPaleBrickCourt.place(s,detail?"panorama":"archive");
 seam(s,house);seam(s,front);
 return 2;
}
